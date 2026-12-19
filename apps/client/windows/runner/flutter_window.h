#ifndef RUNNER_FLUTTER_WINDOW_H_
#define RUNNER_FLUTTER_WINDOW_H_

#include <flutter/dart_project.h>
#include <flutter/flutter_view_controller.h>

#include <memory>
#include <optional>
#include <string>

#include "bugu_plugin.h"
#include "win32_window.h"

// A window that hosts the Flutter view and native Bugu Tunes Windows services.
class FlutterWindow : public Win32Window {
 public:
  explicit FlutterWindow(const flutter::DartProject& project,
                         std::optional<std::string> initial_link = std::nullopt);
  virtual ~FlutterWindow();

 protected:
  // Win32Window:
  bool OnCreate() override;
  void OnDestroy() override;
  LRESULT MessageHandler(HWND window, UINT const message, WPARAM const wparam,
                         LPARAM const lparam) noexcept override;

 private:
  flutter::DartProject project_;
  std::optional<std::string> initial_link_;
  std::unique_ptr<flutter::FlutterViewController> flutter_controller_;
  std::unique_ptr<BuguPlugin> plugin_;
};

#endif  // RUNNER_FLUTTER_WINDOW_H_
