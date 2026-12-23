cmake_minimum_required(VERSION 3.14)
project(runner LANGUAGES CXX)

include(FetchContent)

# Fetch official Microsoft.Web.WebView2 NuGet package (zip archive) for native
# Turnstile verification dialog without requiring external nuget.exe.
set(WEBVIEW2_VERSION "1.0.4402.50")
FetchContent_Declare(
  webview2
  URL "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/${WEBVIEW2_VERSION}/microsoft.web.webview2.${WEBVIEW2_VERSION}.nupkg"
  DOWNLOAD_EXTRACT_TIMESTAMP TRUE
)
FetchContent_MakeAvailable(webview2)

if(CMAKE_VS_PLATFORM_NAME STREQUAL "ARM64" OR CMAKE_SYSTEM_PROCESSOR MATCHES "ARM64")
  set(WEBVIEW2_ARCH "arm64")
elseif(CMAKE_SIZEOF_VOID_P EQUAL 8)
  set(WEBVIEW2_ARCH "x64")
else()
  set(WEBVIEW2_ARCH "x86")
endif()

add_executable(${BINARY_NAME} WIN32
  "bugu_plugin.cpp"
  "flutter_window.cpp"
  "main.cpp"
  "recorder_audio.cpp"
  "session_store.cpp"
  "turnstile_dialog.cpp"
  "utils.cpp"
  "win32_window.cpp"
  "windows_auto_player.cpp"
  "windows_updater.cpp"
  "${FLUTTER_MANAGED_DIR}/generated_plugin_registrant.cc"
  "Runner.rc"
  "runner.exe.manifest"
)

apply_standard_settings(${BINARY_NAME})

target_compile_definitions(${BINARY_NAME} PRIVATE "FLUTTER_VERSION=\"${FLUTTER_VERSION}\"")
target_compile_definitions(${BINARY_NAME} PRIVATE "FLUTTER_VERSION_MAJOR=${FLUTTER_VERSION_MAJOR}")
target_compile_definitions(${BINARY_NAME} PRIVATE "FLUTTER_VERSION_MINOR=${FLUTTER_VERSION_MINOR}")
target_compile_definitions(${BINARY_NAME} PRIVATE "FLUTTER_VERSION_PATCH=${FLUTTER_VERSION_PATCH}")
target_compile_definitions(${BINARY_NAME} PRIVATE "FLUTTER_VERSION_BUILD=${FLUTTER_VERSION_BUILD}")
target_compile_definitions(${BINARY_NAME} PRIVATE "NOMINMAX")

target_include_directories(${BINARY_NAME} PRIVATE
  "${CMAKE_SOURCE_DIR}"
  "${webview2_SOURCE_DIR}/build/native/include"
)

target_link_libraries(${BINARY_NAME} PRIVATE
  flutter
  flutter_wrapper_app
  "dwmapi.lib"
  "comdlg32.lib"
  "winmm.lib"
  "crypt32.lib"
  "bcrypt.lib"
  "winhttp.lib"
  "shell32.lib"
  "${webview2_SOURCE_DIR}/build/native/${WEBVIEW2_ARCH}/WebView2LoaderStatic.lib"
)

add_dependencies(${BINARY_NAME} flutter_assemble)

# Native C++ unit tests for auto-play compiler, scan codes, focus/drift guards, and DPAPI.
add_executable(bugu_windows_tests
  "windows_tests.cpp"
  "windows_auto_player.cpp"
  "windows_updater.cpp"
  "session_store.cpp"
)
apply_standard_settings(bugu_windows_tests)
target_compile_definitions(bugu_windows_tests PRIVATE "NOMINMAX")
target_link_libraries(bugu_windows_tests PRIVATE "winmm.lib" "crypt32.lib" "bcrypt.lib" "shell32.lib")
