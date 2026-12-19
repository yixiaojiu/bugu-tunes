#ifndef RUNNER_TURNSTILE_DIALOG_H_
#define RUNNER_TURNSTILE_DIALOG_H_

#include <windows.h>

#include <functional>
#include <optional>
#include <string>

// Modal WebView2 window for Cloudflare Turnstile verification on Windows.
// Resolves callback with the Turnstile token, or std::nullopt if cancelled,
// or sets error message if WebView2 runtime is unavailable / load fails.
void ShowTurnstileDialog(
    HWND owner_hwnd,
    const std::wstring& url,
    const std::wstring& title,
    const std::wstring& user_data_folder,
    std::function<void(std::optional<std::string> token,
                       std::string error)> on_complete);

#endif  // RUNNER_TURNSTILE_DIALOG_H_
