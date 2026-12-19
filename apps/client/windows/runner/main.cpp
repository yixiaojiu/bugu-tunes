#include <flutter/dart_project.h>
#include <flutter/flutter_view_controller.h>
#include <windows.h>

#include <algorithm>

#include "bugu_plugin.h"
#include "flutter_window.h"
#include "utils.h"

int APIENTRY wWinMain(_In_ HINSTANCE instance, _In_opt_ HINSTANCE prev,
                      _In_ wchar_t *command_line, _In_ int show_command) {
  if (!::AttachConsole(ATTACH_PARENT_PROCESS) && ::IsDebuggerPresent()) {
    CreateAndAttachConsole();
  }

  ::CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);

  flutter::DartProject project(L"data");

  std::vector<std::string> command_line_arguments =
      GetCommandLineArguments();
  const auto initial_link = ParseDeepLinkSongId(command_line_arguments);

  project.set_dart_entrypoint_arguments(std::move(command_line_arguments));

  FlutterWindow window(project, initial_link);

  // Convert physical work area to logical 96-DPI coordinates before centering,
  // because Win32Window::Create scales both origin and size by monitor DPI.
  int dpi = 96;
  if (HDC hdc = ::GetDC(nullptr)) {
    const int x_dpi = ::GetDeviceCaps(hdc, LOGPIXELSX);
    if (x_dpi > 0) dpi = x_dpi;
    ::ReleaseDC(nullptr, hdc);
  }

  int width = 1160;
  int height = 760;
  int origin_x = 60;
  int origin_y = 40;
  RECT work_area{};
  if (::SystemParametersInfoW(SPI_GETWORKAREA, 0, &work_area, 0)) {
    const int avail_w = ::MulDiv(work_area.right - work_area.left, 96, dpi);
    const int avail_h = ::MulDiv(work_area.bottom - work_area.top, 96, dpi);
    const int left_logical = ::MulDiv(work_area.left, 96, dpi);
    const int top_logical = ::MulDiv(work_area.top, 96, dpi);
    width = std::min(width, std::max(760, avail_w - 40));
    height = std::min(height, std::max(560, avail_h - 40));
    origin_x = left_logical + std::max(0, (avail_w - width) / 2);
    origin_y = top_logical + std::max(0, (avail_h - height) / 2);
  }

  Win32Window::Point origin(origin_x, origin_y);
  Win32Window::Size size(width, height);
  if (!window.Create(L"\u5E03\u8C37\u5C0F\u8C03", origin, size)) {
    return EXIT_FAILURE;
  }
  window.SetQuitOnClose(true);

  ::MSG msg;
  while (::GetMessage(&msg, nullptr, 0, 0)) {
    ::TranslateMessage(&msg);
    ::DispatchMessage(&msg);
  }

  ::CoUninitialize();
  return EXIT_SUCCESS;
}
