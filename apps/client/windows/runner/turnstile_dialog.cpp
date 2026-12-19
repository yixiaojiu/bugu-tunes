#include "turnstile_dialog.h"

#include <WebView2.h>
#include <wrl.h>
#include <wrl/event.h>

#include <algorithm>
#include <memory>

#include "utils.h"

namespace {

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

constexpr wchar_t kTurnstileWindowClass[] = L"BUGU_TUNES_TURNSTILE_DIALOG";

struct TurnstileDialogState {
  HWND hwnd = nullptr;
  HWND owner = nullptr;
  std::wstring allowed_url;
  std::function<void(std::optional<std::string>, std::string)> on_complete;
  ComPtr<ICoreWebView2Controller> controller;
  ComPtr<ICoreWebView2> webview;
  bool finished = false;

  void Finish(std::optional<std::string> token, std::string error) {
    if (finished) return;
    finished = true;
    auto cb = std::move(on_complete);
    if (controller) {
      controller->Close();
      controller.Reset();
      webview.Reset();
    }
    if (owner && ::IsWindow(owner)) {
      ::EnableWindow(owner, TRUE);
      ::SetForegroundWindow(owner);
    }
    if (hwnd && ::IsWindow(hwnd)) {
      ::DestroyWindow(hwnd);
    }
    hwnd = nullptr;
    if (cb) {
      cb(std::move(token), std::move(error));
    }
  }
};

struct WindowStateHolder {
  std::shared_ptr<TurnstileDialogState> state;
};

LRESULT CALLBACK TurnstileWndProc(HWND hwnd,
                                  UINT message,
                                  WPARAM wparam,
                                  LPARAM lparam) {
  auto* holder = reinterpret_cast<WindowStateHolder*>(
      ::GetWindowLongPtrW(hwnd, GWLP_USERDATA));
  switch (message) {
    case WM_SIZE:
      if (holder && holder->state && holder->state->controller) {
        RECT bounds{};
        ::GetClientRect(hwnd, &bounds);
        holder->state->controller->put_Bounds(bounds);
      }
      return 0;
    case WM_CLOSE:
      if (holder && holder->state) {
        holder->state->Finish(std::nullopt, "");
      } else {
        ::DestroyWindow(hwnd);
      }
      return 0;
    case WM_NCDESTROY:
      if (holder) {
        ::SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
        if (holder->state && !holder->state->finished) {
          holder->state->hwnd = nullptr;
          holder->state->Finish(std::nullopt, "");
        }
        delete holder;
      }
      return 0;
  }
  return ::DefWindowProcW(hwnd, message, wparam, lparam);
}

bool RegisterTurnstileClass() {
  static bool registered = false;
  if (registered) return true;
  WNDCLASSEXW wc{};
  wc.cbSize = sizeof(wc);
  wc.lpfnWndProc = TurnstileWndProc;
  wc.hInstance = ::GetModuleHandleW(nullptr);
  wc.hCursor = ::LoadCursorW(nullptr, IDC_ARROW);
  wc.hbrBackground = reinterpret_cast<HBRUSH>(COLOR_WINDOW + 1);
  wc.lpszClassName = kTurnstileWindowClass;
  registered = (::RegisterClassExW(&wc) != 0);
  return registered;
}

// Strips trailing slash on path even when a query string is present
// (e.g., https://host/client/turnstile/?lang=zh-CN -> https://host/client/turnstile?lang=zh-CN).
std::wstring NormalizeUrl(const std::wstring& u) {
  const size_t q = u.find(L'?');
  std::wstring base = q == std::wstring::npos ? u : u.substr(0, q);
  const std::wstring query = q == std::wstring::npos ? L"" : u.substr(q);
  while (!base.empty() && base.back() == L'/') {
    base.pop_back();
  }
  return base + query;
}

}  // namespace

void ShowTurnstileDialog(
    HWND owner_hwnd,
    const std::wstring& url,
    const std::wstring& title,
    const std::wstring& user_data_folder,
    std::function<void(std::optional<std::string> token,
                       std::string error)> on_complete) {
  if (!RegisterTurnstileClass()) {
    on_complete(std::nullopt, "webview_window_failed");
    return;
  }

  UINT dpi = 96;
  if (owner_hwnd) {
    dpi = ::GetDpiForWindow(owner_hwnd);
  }
  const int width = ::MulDiv(420, static_cast<int>(dpi), 96);
  const int height = ::MulDiv(340, static_cast<int>(dpi), 96);

  int x = CW_USEDEFAULT;
  int y = CW_USEDEFAULT;
  RECT owner_rect{};
  if (owner_hwnd && ::GetWindowRect(owner_hwnd, &owner_rect)) {
    x = owner_rect.left + ((owner_rect.right - owner_rect.left) - width) / 2;
    y = owner_rect.top + ((owner_rect.bottom - owner_rect.top) - height) / 2;
  }

  auto state = std::make_shared<TurnstileDialogState>();
  state->owner = owner_hwnd;
  state->allowed_url = NormalizeUrl(url);
  state->on_complete = std::move(on_complete);

  HWND dialog = ::CreateWindowExW(
      WS_EX_DLGMODALFRAME,
      kTurnstileWindowClass,
      title.c_str(),
      WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_VISIBLE,
      x, y, width, height,
      owner_hwnd,
      nullptr,
      ::GetModuleHandleW(nullptr),
      nullptr);

  if (!dialog) {
    state->Finish(std::nullopt, "webview_window_failed");
    return;
  }

  state->hwnd = dialog;
  auto* holder = new WindowStateHolder{state};
  ::SetWindowLongPtrW(dialog, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(holder));
  if (owner_hwnd && ::IsWindow(owner_hwnd)) {
    ::EnableWindow(owner_hwnd, FALSE);
  }

  const HRESULT hr = ::CreateCoreWebView2EnvironmentWithOptions(
      nullptr,
      user_data_folder.c_str(),
      nullptr,
      Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
          [state, dialog, url](HRESULT env_hr,
                               ICoreWebView2Environment* env) -> HRESULT {
            if (state->finished || !::IsWindow(dialog)) return S_OK;
            if (FAILED(env_hr) || !env) {
              state->Finish(std::nullopt, "webview2_unavailable");
              return S_OK;
            }
            env->CreateCoreWebView2Controller(
                dialog,
                Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                    [state, dialog, url](
                        HRESULT ctrl_hr,
                        ICoreWebView2Controller* controller) -> HRESULT {
                      if (state->finished || !::IsWindow(dialog)) {
                        if (controller) controller->Close();
                        return S_OK;
                      }
                      if (FAILED(ctrl_hr) || !controller) {
                        state->Finish(std::nullopt,
                                      "webview2_controller_failed");
                        return S_OK;
                      }
                      state->controller = controller;
                      controller->get_CoreWebView2(&state->webview);
                      if (!state->webview) {
                        state->Finish(std::nullopt, "webview2_core_failed");
                        return S_OK;
                      }

                      RECT bounds{};
                      ::GetClientRect(dialog, &bounds);
                      controller->put_Bounds(bounds);

                      ComPtr<ICoreWebView2Settings> settings;
                      if (SUCCEEDED(state->webview->get_Settings(&settings)) &&
                          settings) {
                        settings->put_AreDefaultContextMenusEnabled(FALSE);
                        settings->put_AreDevToolsEnabled(FALSE);
                        settings->put_IsStatusBarEnabled(FALSE);
                        settings->put_IsZoomControlEnabled(FALSE);
                        settings->put_IsWebMessageEnabled(TRUE);
                        settings->put_IsScriptEnabled(TRUE);
                      }

                      state->webview->AddScriptToExecuteOnDocumentCreated(
                          L"window.BuguVerification = { postMessage: function(t) {"
                          L"  if (window.chrome && window.chrome.webview) {"
                          L"    window.chrome.webview.postMessage(String(t));"
                          L"  }"
                          L"} };",
                          nullptr);

                      // Restrict top-level navigation to the exact Turnstile page.
                      EventRegistrationToken nav_token{};
                      state->webview->add_NavigationStarting(
                          Callback<ICoreWebView2NavigationStartingEventHandler>(
                              [state](ICoreWebView2*,
                                      ICoreWebView2NavigationStartingEventArgs* args)
                                  -> HRESULT {
                                if (state->finished) return S_OK;
                                LPWSTR uri = nullptr;
                                if (SUCCEEDED(args->get_Uri(&uri)) && uri) {
                                  const std::wstring target = NormalizeUrl(uri);
                                  ::CoTaskMemFree(uri);
                                  if (target != state->allowed_url) {
                                    args->put_Cancel(TRUE);
                                  }
                                }
                                return S_OK;
                              })
                              .Get(),
                          &nav_token);

                      // Block target="_blank" popup windows (e.g., Turnstile Privacy/Terms links).
                      EventRegistrationToken new_win_token{};
                      state->webview->add_NewWindowRequested(
                          Callback<ICoreWebView2NewWindowRequestedEventHandler>(
                              [](ICoreWebView2*,
                                 ICoreWebView2NewWindowRequestedEventArgs* args)
                                  -> HRESULT {
                                args->put_Handled(TRUE);
                                return S_OK;
                              })
                              .Get(),
                          &new_win_token);

                      // Report main-frame load failures cleanly instead of showing raw Edge error page.
                      EventRegistrationToken nav_done_token{};
                      state->webview->add_NavigationCompleted(
                          Callback<ICoreWebView2NavigationCompletedEventHandler>(
                              [state](ICoreWebView2*,
                                      ICoreWebView2NavigationCompletedEventArgs* args)
                                  -> HRESULT {
                                if (state->finished) return S_OK;
                                BOOL ok = FALSE;
                                if (SUCCEEDED(args->get_IsSuccess(&ok)) && !ok) {
                                  COREWEBVIEW2_WEB_ERROR_STATUS status =
                                      COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN;
                                  args->get_WebErrorStatus(&status);
                                  if (status !=
                                      COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED) {
                                    state->Finish(std::nullopt,
                                                  "webview2_navigation_failed");
                                  }
                                }
                                return S_OK;
                              })
                              .Get(),
                          &nav_done_token);

                      EventRegistrationToken msg_token{};
                      state->webview->add_WebMessageReceived(
                          Callback<ICoreWebView2WebMessageReceivedEventHandler>(
                              [state](ICoreWebView2*,
                                      ICoreWebView2WebMessageReceivedEventArgs* args)
                                  -> HRESULT {
                                if (state->finished) return S_OK;
                                LPWSTR msg = nullptr;
                                if (SUCCEEDED(args->TryGetWebMessageAsString(&msg)) &&
                                    msg) {
                                  std::string token = Utf8FromUtf16(msg);
                                  ::CoTaskMemFree(msg);
                                  if (!token.empty()) {
                                    state->Finish(std::move(token), "");
                                  }
                                }
                                return S_OK;
                              })
                              .Get(),
                          &msg_token);

                      state->webview->Navigate(url.c_str());
                      return S_OK;
                    })
                    .Get());
            return S_OK;
          })
          .Get());

  if (FAILED(hr)) {
    state->Finish(std::nullopt, "webview2_unavailable");
  }
}
