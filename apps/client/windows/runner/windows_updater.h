#ifndef RUNNER_WINDOWS_UPDATER_H_
#define RUNNER_WINDOWS_UPDATER_H_

#include <windows.h>

#include <optional>
#include <string>

struct PreparedUpdate {
  bool ok = false;
  std::string error_code;
  std::string error_message;
  std::wstring payload_dir;
  std::wstring stage_dir;
  std::wstring exe_dir;
  bool needs_elevation = false;
};

// Computes lowercase 64-hex SHA-256 digest of a file using Windows BCrypt.
std::optional<std::string> ComputeFileSha256(const std::wstring& file_path);

// Validates that a string is a 64-char lowercase hexadecimal SHA-256 digest.
bool IsValidSha256Hex(const std::string& value);

// Escapes a string for use inside a PowerShell single-quoted literal.
std::wstring EscapePowerShellSingleQuoted(const std::wstring& input);

// Resolves the directory containing bugu_tunes.exe inside an extracted folder.
// Supports both flat archives and archives with a single top-level wrapper dir.
std::optional<std::wstring> ResolveUpdatePayloadDir(
    const std::wstring& extract_dir);

// Builds the detached PowerShell script that waits for parent exit, copies
// updated files while preserving user_data/, restarts the app, and cleans up.
std::string BuildUpdateScriptUtf8(DWORD parent_pid,
                                  const std::wstring& payload_dir,
                                  const std::wstring& target_dir,
                                  const std::wstring& stage_dir);

// Checks whether target directory is writable by the current process.
bool IsUpdateDirWritable(const std::wstring& dir);

// Verifies SHA-256 of zip_path, extracts it into stage_dir\extracted, and
// validates that bugu_tunes.exe is present in the extracted payload.
PreparedUpdate PrepareWindowsUpdate(const std::wstring& zip_path,
                                    const std::string& expected_sha256,
                                    const std::wstring& exe_dir);

// Spawns the detached update script (elevating only if exe_dir is read-only).
bool LaunchDetachedWindowsUpdate(const std::wstring& payload_dir,
                                 const std::wstring& stage_dir,
                                 const std::wstring& exe_dir,
                                 std::string* error_out);

#endif  // RUNNER_WINDOWS_UPDATER_H_
