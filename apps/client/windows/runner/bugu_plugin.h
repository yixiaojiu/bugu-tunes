#ifndef RUNNER_BUGU_PLUGIN_H_
#define RUNNER_BUGU_PLUGIN_H_

#include <flutter/flutter_engine.h>
#include <flutter/method_channel.h>
#include <flutter/standard_method_codec.h>
#include <windows.h>

#include <atomic>
#include <functional>
#include <memory>
#include <mutex>
#include <optional>
#include <string>
#include <vector>

#include "recorder_audio.h"
#include "session_store.h"
#include "windows_auto_player.h"

class BuguPlugin {
 public:
  static constexpr UINT kMsgWinStateChanged = WM_APP + 101;
  static constexpr UINT kMsgUiTasks = WM_APP + 102;
  static constexpr UINT_PTR kAudioTimerId = 1001;
  static constexpr UINT_PTR kArmTimerId = 1002;

  BuguPlugin(HWND hwnd,
             flutter::FlutterEngine* engine,
             std::optional<std::string> initial_link);
  ~BuguPlugin();

  // Handles WM_HOTKEY, WM_TIMER, WM_APP notifications from FlutterWindow.
  bool HandleWindowMessage(HWND hwnd,
                           UINT message,
                           WPARAM wparam,
                           LPARAM lparam);

 private:
  void HandleMethodCall(
      const flutter::MethodCall<flutter::EncodableValue>& call,
      std::unique_ptr<flutter::MethodResult<flutter::EncodableValue>> result);

  flutter::EncodableMap BuildWinStatusMap(bool refresh_game = true) const;
  void PushWinStatus();
  void OnAudioTimer();
  void OnArmTimer();
  enum class UrlOpenResult { kInvalid, kOpened, kFailed };
  UrlOpenResult OpenHttpsUrl(const std::string& url) const;
  bool CopyTextToClipboard(const std::string& utf8) const;
  bool RelaunchAsAdmin() const;

  struct UiTaskQueue {
    std::mutex mu;
    std::atomic<bool> alive{true};
    std::vector<std::function<void()>> tasks;
  };
  void DrainUiTasks();

  HWND hwnd_ = nullptr;
  std::shared_ptr<UiTaskQueue> ui_queue_ = std::make_shared<UiTaskQueue>();
  std::wstring local_dir_;
  std::wstring data_dir_;
  std::wstring webview_dir_;
  std::optional<std::string> initial_link_;
  bool last_audio_playing_ = false;

  std::unique_ptr<flutter::MethodChannel<flutter::EncodableValue>> channel_;
  std::unique_ptr<SessionStore> session_store_;
  std::unique_ptr<RecorderAudio> audio_;
  std::unique_ptr<WindowsAutoPlayer> auto_player_;
};

std::optional<std::string> ParseDeepLinkSongId(
    const std::vector<std::string>& args);

#endif  // RUNNER_BUGU_PLUGIN_H_
