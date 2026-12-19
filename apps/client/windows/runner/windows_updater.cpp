#include "windows_updater.h"

#include <bcrypt.h>
#include <shellapi.h>

#include <algorithm>
#include <array>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <vector>

namespace {

std::string WideToUtf8(const std::wstring& wide) {
  if (wide.empty()) return std::string();
  const int needed = ::WideCharToMultiByte(
      CP_UTF8, 0, wide.data(), static_cast<int>(wide.size()), nullptr, 0,
      nullptr, nullptr);
  if (needed <= 0) return std::string();
  std::string utf8(static_cast<size_t>(needed), '\0');
  if (::WideCharToMultiByte(CP_UTF8, 0, wide.data(),
                            static_cast<int>(wide.size()), utf8.data(), needed,
                            nullptr, nullptr) <= 0) {
    return std::string();
  }
  return utf8;
}

constexpr wchar_t kAppExeName[] = L"bugu_tunes.exe";
constexpr wchar_t kStagePrefix[] = L"BuguTunesUpdate_";

bool IsRegularNonReparseFile(const std::filesystem::path& path) {
  const DWORD attrs = ::GetFileAttributesW(path.c_str());
  if (attrs == INVALID_FILE_ATTRIBUTES) return false;
  if (attrs & FILE_ATTRIBUTE_DIRECTORY) return false;
  if (attrs & FILE_ATTRIBUTE_REPARSE_POINT) return false;
  return true;
}

bool IsRegularNonReparseDir(const std::filesystem::path& path) {
  const DWORD attrs = ::GetFileAttributesW(path.c_str());
  if (attrs == INVALID_FILE_ATTRIBUTES) return false;
  if (!(attrs & FILE_ATTRIBUTE_DIRECTORY)) return false;
  if (attrs & FILE_ATTRIBUTE_REPARSE_POINT) return false;
  return true;
}

std::wstring System32Path(const wchar_t* relative) {
  wchar_t sys_dir[MAX_PATH * 2]{};
  const UINT len =
      ::GetSystemDirectoryW(sys_dir, static_cast<UINT>(std::size(sys_dir)));
  if (len == 0 || len >= std::size(sys_dir)) {
    return relative;
  }
  return std::wstring(sys_dir, len) + L"\\" + relative;
}

std::wstring TempDirPath() {
  wchar_t buf[MAX_PATH * 2]{};
  const DWORD len = ::GetTempPathW(static_cast<DWORD>(std::size(buf)), buf);
  if (len == 0 || len >= std::size(buf)) return L".";
  std::wstring dir(buf, len);
  while (dir.size() > 3 && (dir.back() == L'\\' || dir.back() == L'/')) {
    dir.pop_back();
  }
  return dir;
}

bool RunHiddenProcessAndWait(const std::wstring& application,
                             std::wstring command_line,
                             DWORD timeout_ms) {
  STARTUPINFOW si{};
  si.cb = sizeof(si);
  si.dwFlags = STARTF_USESHOWWINDOW;
  si.wShowWindow = SW_HIDE;
  PROCESS_INFORMATION pi{};
  const BOOL ok = ::CreateProcessW(
      application.c_str(), command_line.data(), nullptr, nullptr, FALSE,
      CREATE_NO_WINDOW, nullptr, nullptr, &si, &pi);
  if (!ok) return false;

  const DWORD wait = ::WaitForSingleObject(pi.hProcess, timeout_ms);
  DWORD exit_code = 1;
  if (wait == WAIT_OBJECT_0) {
    ::GetExitCodeProcess(pi.hProcess, &exit_code);
  } else {
    ::TerminateProcess(pi.hProcess, 1);
  }
  ::CloseHandle(pi.hThread);
  ::CloseHandle(pi.hProcess);
  return wait == WAIT_OBJECT_0 && exit_code == 0;
}

bool ExtractZipArchive(const std::wstring& zip_path,
                       const std::wstring& extract_dir) {
  std::error_code ec;
  std::filesystem::remove_all(extract_dir, ec);
  ec.clear();
  std::filesystem::create_directories(extract_dir, ec);
  if (ec) return false;

  // Prefer built-in Windows tar.exe (fast, UTF-8 safe).
  const std::wstring tar_exe = System32Path(L"tar.exe");
  if (IsRegularNonReparseFile(tar_exe)) {
    std::wstring cmd =
        L"\"" + tar_exe + L"\" -xf \"" + zip_path + L"\" -C \"" +
        extract_dir + L"\"";
    if (RunHiddenProcessAndWait(tar_exe, cmd, 90000)) {
      return true;
    }
    std::filesystem::remove_all(extract_dir, ec);
    ec.clear();
    std::filesystem::create_directories(extract_dir, ec);
  }

  // Fallback to built-in Windows PowerShell Expand-Archive.
  const std::wstring ps_exe =
      System32Path(L"WindowsPowerShell\\v1.0\\powershell.exe");
  if (!IsRegularNonReparseFile(ps_exe)) return false;
  const std::wstring ps_zip = EscapePowerShellSingleQuoted(zip_path);
  const std::wstring ps_dst = EscapePowerShellSingleQuoted(extract_dir);
  std::wstring cmd =
      L"\"" + ps_exe +
      L"\" -NoProfile -NonInteractive -WindowStyle Hidden -Command "
      L"\"Expand-Archive -LiteralPath '" +
      ps_zip + L"' -DestinationPath '" + ps_dst + L"' -Force\"";
  return RunHiddenProcessAndWait(ps_exe, cmd, 120000);
}

std::wstring ToLowerCopy(std::wstring s) {
  std::transform(s.begin(), s.end(), s.begin(),
                 [](wchar_t c) { return static_cast<wchar_t>(::towlower(c)); });
  return s;
}

bool IsSafeStageDirectory(const std::wstring& stage_dir) {
  std::error_code ec;
  const auto canonical_stage =
      std::filesystem::weakly_canonical(std::filesystem::path(stage_dir), ec);
  if (ec) return false;
  const auto canonical_temp =
      std::filesystem::weakly_canonical(std::filesystem::path(TempDirPath()), ec);
  if (ec) return false;

  const auto parent = canonical_stage.parent_path();
  if (ToLowerCopy(parent.wstring()) != ToLowerCopy(canonical_temp.wstring())) {
    return false;
  }
  const std::wstring name = canonical_stage.filename().wstring();
  return name.rfind(kStagePrefix, 0) == 0;
}

bool IsPathInsideDir(const std::wstring& child, const std::wstring& parent) {
  std::error_code ec;
  const auto c_child =
      std::filesystem::weakly_canonical(std::filesystem::path(child), ec);
  if (ec) return false;
  const auto c_parent =
      std::filesystem::weakly_canonical(std::filesystem::path(parent), ec);
  if (ec) return false;

  const std::wstring s_child = ToLowerCopy(c_child.wstring());
  std::wstring s_parent = ToLowerCopy(c_parent.wstring());
  if (s_child == s_parent) return true;
  if (!s_parent.empty() && s_parent.back() != L'\\') {
    s_parent.push_back(L'\\');
  }
  return s_child.rfind(s_parent, 0) == 0;
}

}  // namespace

bool IsValidSha256Hex(const std::string& value) {
  if (value.size() != 64) return false;
  for (unsigned char c : value) {
    const bool is_digit = (c >= '0' && c <= '9');
    const bool is_hex_lower = (c >= 'a' && c <= 'f');
    if (!is_digit && !is_hex_lower) return false;
  }
  return true;
}

std::wstring EscapePowerShellSingleQuoted(const std::wstring& input) {
  std::wstring out;
  out.reserve(input.size() + 8);
  for (wchar_t c : input) {
    if (c == L'\'') {
      out.push_back(L'\'');
      out.push_back(L'\'');
    } else {
      out.push_back(c);
    }
  }
  return out;
}

std::optional<std::string> ComputeFileSha256(const std::wstring& file_path) {
  std::ifstream in(std::filesystem::path(file_path), std::ios::binary);
  if (!in.is_open()) return std::nullopt;

  BCRYPT_ALG_HANDLE alg = nullptr;
  BCRYPT_HASH_HANDLE hash = nullptr;
  DWORD hash_obj_size = 0;
  DWORD hash_len = 0;
  DWORD cb_data = 0;

  auto cleanup = [&]() {
    if (hash) ::BCryptDestroyHash(hash);
    if (alg) ::BCryptCloseAlgorithmProvider(alg, 0);
  };

  if (::BCryptOpenAlgorithmProvider(&alg, BCRYPT_SHA256_ALGORITHM, nullptr,
                                    0) != 0) {
    cleanup();
    return std::nullopt;
  }
  if (::BCryptGetProperty(alg, BCRYPT_OBJECT_LENGTH,
                          reinterpret_cast<PUCHAR>(&hash_obj_size),
                          sizeof(hash_obj_size), &cb_data, 0) != 0 ||
      ::BCryptGetProperty(alg, BCRYPT_HASH_LENGTH,
                          reinterpret_cast<PUCHAR>(&hash_len),
                          sizeof(hash_len), &cb_data, 0) != 0 ||
      hash_len != 32) {
    cleanup();
    return std::nullopt;
  }

  std::vector<UCHAR> hash_obj(hash_obj_size);
  if (::BCryptCreateHash(alg, &hash, hash_obj.data(), hash_obj_size, nullptr,
                         0, 0) != 0) {
    cleanup();
    return std::nullopt;
  }

  std::array<char, 65536> buffer{};
  while (in.good()) {
    in.read(buffer.data(), static_cast<std::streamsize>(buffer.size()));
    const std::streamsize count = in.gcount();
    if (count > 0) {
      if (::BCryptHashData(hash, reinterpret_cast<PUCHAR>(buffer.data()),
                           static_cast<ULONG>(count), 0) != 0) {
        cleanup();
        return std::nullopt;
      }
    }
  }
  if (in.bad()) {
    cleanup();
    return std::nullopt;
  }

  std::array<UCHAR, 32> digest{};
  if (::BCryptFinishHash(hash, digest.data(), static_cast<ULONG>(digest.size()),
                         0) != 0) {
    cleanup();
    return std::nullopt;
  }
  cleanup();

  static constexpr char kHex[] = "0123456789abcdef";
  std::string hex;
  hex.reserve(64);
  for (UCHAR b : digest) {
    hex.push_back(kHex[(b >> 4) & 0xF]);
    hex.push_back(kHex[b & 0xF]);
  }
  return hex;
}

std::optional<std::wstring> ResolveUpdatePayloadDir(
    const std::wstring& extract_dir) {
  const std::filesystem::path root(extract_dir);
  if (!IsRegularNonReparseDir(root)) return std::nullopt;

  if (IsRegularNonReparseFile(root / kAppExeName)) {
    return root.wstring();
  }

  // Support archives that wrap all files inside a single top-level directory.
  std::error_code ec;
  std::vector<std::filesystem::path> child_dirs;
  int child_files = 0;
  for (const auto& entry : std::filesystem::directory_iterator(root, ec)) {
    if (ec) return std::nullopt;
    const auto p = entry.path();
    if (IsRegularNonReparseDir(p)) {
      child_dirs.push_back(p);
    } else {
      child_files++;
    }
  }
  if (child_files == 0 && child_dirs.size() == 1 &&
      IsRegularNonReparseFile(child_dirs[0] / kAppExeName)) {
    return child_dirs[0].wstring();
  }
  return std::nullopt;
}

bool IsUpdateDirWritable(const std::wstring& dir) {
  const std::wstring probe = dir + L"\\.update_write_probe";
  HANDLE h = ::CreateFileW(probe.c_str(), GENERIC_WRITE, 0, nullptr,
                           CREATE_ALWAYS, FILE_ATTRIBUTE_HIDDEN, nullptr);
  if (h == INVALID_HANDLE_VALUE) return false;
  ::CloseHandle(h);
  ::DeleteFileW(probe.c_str());
  return true;
}

std::string BuildUpdateScriptUtf8(DWORD parent_pid,
                                  const std::wstring& payload_dir,
                                  const std::wstring& target_dir,
                                  const std::wstring& stage_dir) {
  const std::wstring ps_src = EscapePowerShellSingleQuoted(payload_dir);
  const std::wstring ps_dst = EscapePowerShellSingleQuoted(target_dir);
  const std::wstring ps_stage = EscapePowerShellSingleQuoted(stage_dir);

  std::wstring script;
  script += L"$ErrorActionPreference = 'SilentlyContinue'\r\n";
  script += L"$parentPid = " + std::to_wstring(parent_pid) + L"\r\n";
  script += L"$src = '" + ps_src + L"'\r\n";
  script += L"$dst = '" + ps_dst + L"'\r\n";
  script += L"$stage = '" + ps_stage + L"'\r\n";
  script += L"$exe = Join-Path $dst 'bugu_tunes.exe'\r\n";
  script += L"for ($i = 0; $i -lt 80; $i++) {\r\n";
  script +=
      L"  if (-not (Get-Process -Id $parentPid -ErrorAction "
      L"SilentlyContinue)) { break }\r\n";
  script += L"  Start-Sleep -Milliseconds 250\r\n";
  script += L"}\r\n";
  script += L"Start-Sleep -Milliseconds 300\r\n";
  // Copy updated files only (never /MIR or /PURGE) and preserve user_data/.
  script +=
      L"& \"$env:SystemRoot\\System32\\robocopy.exe\" $src $dst /E /IS /IT "
      L"/R:10 /W:1 /XD user_data /NFL /NDL /NJH /NJS /NC /NS /NP | Out-Null\r\n";
  script += L"$rc = $LASTEXITCODE\r\n";
  script += L"if ($rc -lt 8 -and (Test-Path -LiteralPath $exe)) {\r\n";
  script += L"  Start-Process -FilePath $exe -WorkingDirectory $dst\r\n";
  script += L"}\r\n";
  script +=
      L"Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction "
      L"SilentlyContinue\r\n";

  // Prepend UTF-8 BOM so Windows PowerShell 5.1 decodes non-ASCII paths cleanly.
  std::string utf8 = "\xEF\xBB\xBF";
  utf8 += WideToUtf8(script);
  return utf8;
}

PreparedUpdate PrepareWindowsUpdate(const std::wstring& zip_path,
                                    const std::string& expected_sha256,
                                    const std::wstring& exe_dir) {
  PreparedUpdate res;
  res.exe_dir = exe_dir;

  if (!IsValidSha256Hex(expected_sha256)) {
    res.error_code = "invalid_sha256";
    res.error_message = "Expected SHA-256 checksum is invalid";
    return res;
  }

  const std::filesystem::path zip_fs(zip_path);
  const std::wstring stage_dir = zip_fs.parent_path().wstring();
  if (!IsSafeStageDirectory(stage_dir) || !IsRegularNonReparseFile(zip_fs)) {
    res.error_code = "invalid_zip_path";
    res.error_message = "Update package path is missing or invalid";
    return res;
  }

  const auto actual_sha = ComputeFileSha256(zip_path);
  if (!actual_sha.has_value()) {
    res.error_code = "read_failed";
    res.error_message = "Could not read downloaded update package";
    return res;
  }
  if (*actual_sha != expected_sha256) {
    std::error_code ec;
    std::filesystem::remove(zip_fs, ec);
    res.error_code = "sha256_mismatch";
    res.error_message = "SHA-256 verification failed";
    return res;
  }

  const std::wstring extract_dir = stage_dir + L"\\extracted";
  if (!ExtractZipArchive(zip_path, extract_dir)) {
    res.error_code = "extract_failed";
    res.error_message = "Failed to extract update archive";
    return res;
  }

  const auto payload_dir = ResolveUpdatePayloadDir(extract_dir);
  if (!payload_dir.has_value()) {
    res.error_code = "invalid_archive";
    res.error_message = "Update archive does not contain bugu_tunes.exe";
    return res;
  }

  res.ok = true;
  res.payload_dir = *payload_dir;
  res.stage_dir = stage_dir;
  res.needs_elevation = !IsUpdateDirWritable(exe_dir);
  return res;
}

bool LaunchDetachedWindowsUpdate(const std::wstring& payload_dir,
                                 const std::wstring& stage_dir,
                                 const std::wstring& exe_dir,
                                 std::string* error_out) {
  if (!IsSafeStageDirectory(stage_dir) ||
      !IsPathInsideDir(payload_dir, stage_dir) ||
      !IsRegularNonReparseFile(std::filesystem::path(payload_dir) /
                               kAppExeName)) {
    if (error_out) *error_out = "Invalid update staging directory";
    return false;
  }

  const std::wstring script_path = stage_dir + L"\\apply_update.ps1";
  const std::string script_utf8 = BuildUpdateScriptUtf8(
      ::GetCurrentProcessId(), payload_dir, exe_dir, stage_dir);
  {
    std::ofstream out(std::filesystem::path(script_path),
                      std::ios::binary | std::ios::trunc);
    if (!out.is_open()) {
      if (error_out) *error_out = "Failed to write update helper script";
      return false;
    }
    out.write(script_utf8.data(),
              static_cast<std::streamsize>(script_utf8.size()));
    if (!out.good()) {
      if (error_out) *error_out = "Failed to flush update helper script";
      return false;
    }
  }

  const std::wstring ps_exe =
      System32Path(L"WindowsPowerShell\\v1.0\\powershell.exe");
  const std::wstring args =
      L"-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden "
      L"-File \"" +
      script_path + L"\"";

  if (!IsUpdateDirWritable(exe_dir)) {
    SHELLEXECUTEINFOW sei{};
    sei.cbSize = sizeof(sei);
    sei.lpVerb = L"runas";
    sei.lpFile = ps_exe.c_str();
    sei.lpParameters = args.c_str();
    sei.lpDirectory = stage_dir.c_str();
    sei.nShow = SW_HIDE;
    if (!::ShellExecuteExW(&sei)) {
      if (error_out) *error_out = "Administrator approval cancelled";
      return false;
    }
    return true;
  }

  STARTUPINFOW si{};
  si.cb = sizeof(si);
  si.dwFlags = STARTF_USESHOWWINDOW;
  si.wShowWindow = SW_HIDE;
  PROCESS_INFORMATION pi{};
  std::wstring cmd = L"\"" + ps_exe + L"\" " + args;
  const BOOL ok = ::CreateProcessW(
      ps_exe.c_str(), cmd.data(), nullptr, nullptr, FALSE,
      CREATE_NO_WINDOW | DETACHED_PROCESS | CREATE_BREAKAWAY_FROM_JOB, nullptr,
      stage_dir.c_str(), &si, &pi);
  if (!ok) {
    // Retry without CREATE_BREAKAWAY_FROM_JOB in case current job disallows it.
    std::wstring cmd_retry = L"\"" + ps_exe + L"\" " + args;
    const BOOL ok2 = ::CreateProcessW(
        ps_exe.c_str(), cmd_retry.data(), nullptr, nullptr, FALSE,
        CREATE_NO_WINDOW | DETACHED_PROCESS, nullptr, stage_dir.c_str(), &si,
        &pi);
    if (!ok2) {
      if (error_out) *error_out = "Failed to start update process";
      return false;
    }
  }
  ::CloseHandle(pi.hThread);
  ::CloseHandle(pi.hProcess);
  return true;
}
