#ifndef RUNNER_SESSION_STORE_H_
#define RUNNER_SESSION_STORE_H_

#include <optional>
#include <string>

// Windows DPAPI-backed session credential store (mirrors Android Keystore SessionStore.kt).
class SessionStore {
 public:
  explicit SessionStore(std::wstring data_dir);

  std::optional<std::string> Read() const;
  bool Write(const std::optional<std::string>& value) const;

 private:
  std::wstring file_path_;
};

#endif  // RUNNER_SESSION_STORE_H_
