#include "session_store.h"

#include <windows.h>
#include <wincrypt.h>

#include <fstream>
#include <vector>

SessionStore::SessionStore(std::wstring data_dir)
    : file_path_(std::move(data_dir) + L"\\session.bin") {}

std::optional<std::string> SessionStore::Read() const {
  std::ifstream file(file_path_, std::ios::binary | std::ios::ate);
  if (!file.is_open()) {
    return std::nullopt;
  }
  const std::streamsize size = file.tellg();
  if (size <= 0 || size > 64 * 1024) {
    return std::nullopt;
  }
  file.seekg(0, std::ios::beg);
  std::vector<BYTE> cipher(static_cast<size_t>(size));
  if (!file.read(reinterpret_cast<char*>(cipher.data()), size)) {
    return std::nullopt;
  }

  DATA_BLOB in_blob{};
  in_blob.pbData = cipher.data();
  in_blob.cbData = static_cast<DWORD>(cipher.size());

  DATA_BLOB out_blob{};
  if (!::CryptUnprotectData(&in_blob, nullptr, nullptr, nullptr, nullptr,
                            CRYPTPROTECT_UI_FORBIDDEN, &out_blob)) {
    return std::nullopt;
  }
  std::string plain(reinterpret_cast<const char*>(out_blob.pbData),
                    out_blob.cbData);
  ::SecureZeroMemory(out_blob.pbData, out_blob.cbData);
  ::LocalFree(out_blob.pbData);
  return plain;
}

bool SessionStore::Write(const std::optional<std::string>& value) const {
  if (!value.has_value()) {
    ::DeleteFileW(file_path_.c_str());
    return true;
  }

  DATA_BLOB in_blob{};
  in_blob.pbData =
      reinterpret_cast<BYTE*>(const_cast<char*>(value->data()));
  in_blob.cbData = static_cast<DWORD>(value->size());

  DATA_BLOB out_blob{};
  if (!::CryptProtectData(&in_blob, L"BuguTunesSession", nullptr, nullptr,
                          nullptr, CRYPTPROTECT_UI_FORBIDDEN, &out_blob)) {
    return false;
  }

  const std::wstring tmp_path = file_path_ + L".tmp";
  bool ok = false;
  {
    std::ofstream out(tmp_path, std::ios::binary | std::ios::trunc);
    if (out.is_open()) {
      out.write(reinterpret_cast<const char*>(out_blob.pbData),
                static_cast<std::streamsize>(out_blob.cbData));
      out.flush();
      ok = out.good();
    }
  }
  ::LocalFree(out_blob.pbData);

  if (!ok) {
    ::DeleteFileW(tmp_path.c_str());
    return false;
  }
  if (!::MoveFileExW(tmp_path.c_str(), file_path_.c_str(),
                     MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
    ::DeleteFileW(tmp_path.c_str());
    return false;
  }
  return true;
}
