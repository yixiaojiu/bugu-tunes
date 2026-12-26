#include "bugu_plugin.h"

#include <commdlg.h>
#include <fstream>
#include <shellapi.h>
#include <shlobj.h>
#include <winhttp.h>

#include <algorithm>
#include <cctype>
#include <filesystem>
#include <map>
#include <regex>
#include <thread>
#include <utility>

#include "turnstile_dialog.h"
#include "utils.h"
#include "windows_updater.h"

namespace {

std::wstring Utf16FromUtf8(const std::string& utf8) {
  if (utf8.empty()) return std::wstring();
  const int needed = ::MultiByteToWideChar(
      CP_UTF8, MB_ERR_INVALID_CHARS, utf8.data(),
      static_cast<int>(utf8.size()), nullptr, 0);
  if (needed <= 0) return std::wstring();
  std::wstring wide(static_cast<size_t>(needed), L'\0');
  if (::MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, utf8.data(),
                            static_cast<int>(utf8.size()), wide.data(),
                            needed) <= 0) {
    return std::wstring();
  }
  return wide;
}

std::wstring ExecutableDir() {
  wchar_t path[MAX_PATH * 2]{};
  const DWORD len = ::GetModuleFileNameW(nullptr, path,
                                         static_cast<DWORD>(std::size(path)));
  std::wstring full(path, len);
  const size_t pos = full.find_last_of(L"\\/");
  return pos == std::wstring::npos ? L"." : full.substr(0, pos);
}

bool IsDirectoryWritable(const std::wstring& dir) {
  std::error_code ec;
  std::filesystem::create_directories(dir, ec);
  if (ec) return false;
  const std::wstring probe = dir + L"\\.write_probe";
  HANDLE h = ::CreateFileW(probe.c_str(), GENERIC_WRITE, 0, nullptr,
                           CREATE_ALWAYS, FILE_ATTRIBUTE_HIDDEN, nullptr);
  if (h == INVALID_HANDLE_VALUE) {
    return false;
  }
  ::CloseHandle(h);
  ::DeleteFileW(probe.c_str());
  return true;
}

// Prefer portable user_data directory beside the executable so deleting the app
// folder leaves zero residue; fall back to %LOCALAPPDATA%\BuguTunes only if read-only.
std::wstring ResolvePortableBaseDir() {
  const std::wstring portable = ExecutableDir() + L"\\user_data";
  if (IsDirectoryWritable(portable)) {
    return portable;
  }
  PWSTR path = nullptr;
  std::wstring fallback;
  if (SUCCEEDED(::SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr,
                                       &path)) &&
      path) {
    fallback = std::wstring(path) + L"\\BuguTunes";
    ::CoTaskMemFree(path);
  } else {
    fallback = portable;
  }
  std::error_code ec;
  std::filesystem::create_directories(fallback, ec);
  return fallback;
}

int AsInt(const flutter::EncodableValue& value, int fallback = 0) {
  if (auto* v = std::get_if<int32_t>(&value)) return *v;
  if (auto* v = std::get_if<int64_t>(&value)) return static_cast<int>(*v);
  if (auto* v = std::get_if<double>(&value)) return static_cast<int>(*v);
  return fallback;
}

double AsDouble(const flutter::EncodableValue& value, double fallback = 0.0) {
  if (auto* v = std::get_if<double>(&value)) return *v;
  if (auto* v = std::get_if<int32_t>(&value)) return static_cast<double>(*v);
  if (auto* v = std::get_if<int64_t>(&value)) return static_cast<double>(*v);
  return fallback;
}

bool AsBool(const flutter::EncodableValue& value, bool fallback = false) {
  if (auto* v = std::get_if<bool>(&value)) return *v;
  return fallback;
}

std::string AsString(const flutter::EncodableValue& value,
                     const std::string& fallback = "") {
  if (auto* v = std::get_if<std::string>(&value)) return *v;
  return fallback;
}

const flutter::EncodableValue* MapLookup(const flutter::EncodableMap& map,
                                         const char* key) {
  auto it = map.find(flutter::EncodableValue(std::string(key)));
  return it == map.end() ? nullptr : &it->second;
}

bool IsValidSongId(const std::string& s) {
  if (s.size() != 8) return false;
  for (unsigned char c : s) {
    if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9'))) {
      return false;
    }
  }
  return true;
}

std::wstring SanitizeFileName(const std::string& utf8,
                              const std::wstring& default_stem,
                              const std::wstring& ext) {
  std::wstring wide = Utf16FromUtf8(utf8);
  std::wstring cleaned;
  cleaned.reserve(wide.size());
  for (wchar_t c : wide) {
    if (c < 0x20 || c == L'\\' || c == L'/' || c == L':' || c == L'*' ||
        c == L'?' || c == L'"' || c == L'<' || c == L'>' || c == L'|') {
      cleaned.push_back(L' ');
    } else {
      cleaned.push_back(c);
    }
  }
  while (!cleaned.empty() && (cleaned.front() == L' ' || cleaned.front() == L'.')) {
    cleaned.erase(cleaned.begin());
  }
  while (!cleaned.empty() && (cleaned.back() == L' ' || cleaned.back() == L'.')) {
    cleaned.pop_back();
  }
  if (cleaned.empty()) {
    cleaned = default_stem;
  }
  const std::wstring suffix = L"." + ext;
  const bool has_ext =
      cleaned.size() >= suffix.size() &&
      _wcsicmp(cleaned.c_str() + (cleaned.size() - suffix.size()),
               suffix.c_str()) == 0;
  if (!has_ext) {
    cleaned += suffix;
  }
  if (cleaned.size() >= MAX_PATH - 1) {
    cleaned.resize(MAX_PATH - 1 - suffix.size());
    cleaned += suffix;
  }
  return cleaned;
}

// Shows a native Save File dialog and writes bytes.
// Returns 1 if saved, 0 if cancelled, -1 on write error.
int SaveBytesWithDialog(HWND hwnd,
                        const std::vector<uint8_t>& bytes,
                        const std::string& filename_utf8,
                        const std::string& ext_utf8) {
  std::wstring ext = L"png";
  const wchar_t* filter = L"PNG (*.png)\0*.png\0";
  if (ext_utf8 == "mid") {
    ext = L"mid";
    filter = L"MIDI (*.mid)\0*.mid\0";
  } else if (ext_utf8 == "txt") {
    ext = L"txt";
    filter = L"Text (*.txt)\0*.txt\0";
  } else if (ext_utf8 == "json") {
    ext = L"json";
    filter = L"JSON (*.json)\0*.json\0";
  }

  wchar_t file[MAX_PATH]{};
  const std::wstring safe_name =
      SanitizeFileName(filename_utf8, L"bugu-tunes", ext);
  wcsncpy_s(file, safe_name.c_str(), _TRUNCATE);

  OPENFILENAMEW dialog{};
  dialog.lStructSize = sizeof(dialog);
  dialog.hwndOwner = hwnd;
  dialog.lpstrFile = file;
  dialog.nMaxFile = MAX_PATH;
  dialog.lpstrFilter = filter;
  dialog.lpstrDefExt = ext.c_str();
  dialog.Flags = OFN_OVERWRITEPROMPT | OFN_NOCHANGEDIR | OFN_PATHMUSTEXIST;
  if (!::GetSaveFileNameW(&dialog)) {
    return 0;
  }
  std::ofstream out(std::filesystem::path(file), std::ios::binary);
  out.write(reinterpret_cast<const char*>(bytes.data()),
            static_cast<std::streamsize>(bytes.size()));
  out.close();
  return out ? 1 : -1;
}

}  // namespace

std::optional<std::string> ParseDeepLinkSongId(
    const std::vector<std::string>& args) {
  constexpr const char* kPrefix = "bugutunes://song?";
  for (const auto& arg : args) {
    if (arg.rfind(kPrefix, 0) != 0) continue;
    const std::string query = arg.substr(std::char_traits<char>::length(kPrefix));
    size_t start = 0;
    while (start < query.size()) {
      const size_t amp = query.find('&', start);
      const std::string pair =
          amp == std::string::npos ? query.substr(start)
                                   : query.substr(start, amp - start);
      if (pair.rfind("id=", 0) == 0) {
        const std::string id = pair.substr(3);
        if (IsValidSongId(id)) return id;
      }
      if (amp == std::string::npos) break;
      start = amp + 1;
    }
  }
  return std::nullopt;
}

BuguPlugin::BuguPlugin(HWND hwnd,
                       flutter::FlutterEngine* engine,
                       std::optional<std::string> initial_link)
    : hwnd_(hwnd), initial_link_(std::move(initial_link)) {
  local_dir_ = ResolvePortableBaseDir();
#ifdef _DEBUG
  data_dir_ = local_dir_ + L"\\debug";
#else
  data_dir_ = local_dir_ + L"\\release";
#endif
  webview_dir_ = local_dir_ + L"\\webview2";

  std::error_code ec;
  std::filesystem::create_directories(data_dir_, ec);
  std::filesystem::create_directories(webview_dir_, ec);

  session_store_ = std::make_unique<SessionStore>(data_dir_);
  audio_ = std::make_unique<RecorderAudio>();
  auto_player_ = std::make_unique<WindowsAutoPlayer>([this]() {
    if (hwnd_ && ::IsWindow(hwnd_)) {
      ::PostMessageW(hwnd_, kMsgWinStateChanged, 0, 0);
    }
  });

  channel_ =
      std::make_unique<flutter::MethodChannel<flutter::EncodableValue>>(
          engine->messenger(), "top.yixiaojiu.bugu_tunes/recorder",
          &flutter::StandardMethodCodec::GetInstance());

  channel_->SetMethodCallHandler(
      [this](const auto& call, auto result) {
        HandleMethodCall(call, std::move(result));
      });

  if (hwnd_) {
    ::SetTimer(hwnd_, kAudioTimerId, 16, nullptr);
    ::SetTimer(hwnd_, kArmTimerId, 100, nullptr);
  }
}

BuguPlugin::~BuguPlugin() {
  if (ui_queue_) {
    std::lock_guard<std::mutex> lock(ui_queue_->mu);
    ui_queue_->alive.store(false);
    ui_queue_->tasks.clear();
  }
  if (hwnd_ && ::IsWindow(hwnd_)) {
    ::KillTimer(hwnd_, kAudioTimerId);
    ::KillTimer(hwnd_, kArmTimerId);
  }
  if (auto_player_) {
    auto_player_->DisableInput(hwnd_);
    auto_player_.reset();
  }
  if (audio_) {
    audio_->Stop();
    audio_.reset();
  }
  ::SetThreadExecutionState(ES_CONTINUOUS);
  if (channel_) {
    channel_->SetMethodCallHandler(nullptr);
    channel_.reset();
  }
}

bool BuguPlugin::HandleWindowMessage(HWND hwnd,
                                     UINT message,
                                     WPARAM wparam,
                                     LPARAM lparam) {
  if (message == WM_HOTKEY &&
      static_cast<int>(wparam) == WindowsAutoPlayer::kHotkeyF8Id) {
    if (auto_player_) {
      if (!auto_player_->IsPlaying() && auto_player_->IsInputEnabled() &&
          audio_) {
        audio_->Stop();
        if (last_audio_playing_ && channel_) {
          last_audio_playing_ = false;
          channel_->InvokeMethod("position",
                                 std::make_unique<flutter::EncodableValue>(-1));
        }
      }
      auto_player_->HandleHotkeyF8();
    }
    return true;
  }
  if (message == WM_TIMER) {
    if (wparam == kAudioTimerId) {
      OnAudioTimer();
      return true;
    }
    if (wparam == kArmTimerId) {
      OnArmTimer();
      return true;
    }
  }
  if (message == kMsgWinStateChanged) {
    PushWinStatus();
    return true;
  }
  if (message == kMsgUiTasks) {
    DrainUiTasks();
    return true;
  }
  return false;
}

void BuguPlugin::DrainUiTasks() {
  if (!ui_queue_) return;
  std::vector<std::function<void()>> batch;
  {
    std::lock_guard<std::mutex> lock(ui_queue_->mu);
    if (!ui_queue_->alive.load()) return;
    batch.swap(ui_queue_->tasks);
  }
  for (auto& task : batch) {
    if (task) task();
  }
}

void BuguPlugin::OnAudioTimer() {
  if (!audio_ || !channel_) return;
  bool just_finished = false;
  const int pos = audio_->CurrentPositionMs(&just_finished);
  if (just_finished) {
    last_audio_playing_ = false;
    channel_->InvokeMethod("position",
                           std::make_unique<flutter::EncodableValue>(-1));
  } else if (pos >= 0) {
    last_audio_playing_ = true;
    channel_->InvokeMethod("position",
                           std::make_unique<flutter::EncodableValue>(pos));
  } else if (last_audio_playing_) {
    last_audio_playing_ = false;
    channel_->InvokeMethod("position",
                           std::make_unique<flutter::EncodableValue>(-1));
  }
}

void BuguPlugin::OnArmTimer() {
  if (auto_player_) {
    auto_player_->TickArming();
  }
}

flutter::EncodableMap BuguPlugin::BuildWinStatusMap(bool refresh_game) const {
  const AutoPlayStatus st = auto_player_->GetStatus(refresh_game);
  flutter::EncodableMap map;
  map[flutter::EncodableValue("inputEnabled")] =
      flutter::EncodableValue(st.input_enabled);
  map[flutter::EncodableValue("hotkeyRegistered")] =
      flutter::EncodableValue(st.hotkey_registered);
  map[flutter::EncodableValue("phase")] = flutter::EncodableValue(st.phase);
  map[flutter::EncodableValue("armSecondsLeft")] =
      flutter::EncodableValue(st.arm_seconds_left);
  map[flutter::EncodableValue("sentEvents")] =
      flutter::EncodableValue(st.sent_events);
  map[flutter::EncodableValue("totalEvents")] =
      flutter::EncodableValue(st.total_events);
  map[flutter::EncodableValue("maxDriftMs")] =
      flutter::EncodableValue(st.max_drift_ms);
  map[flutter::EncodableValue("activeNoteIndex")] =
      flutter::EncodableValue(st.active_note_index);
  map[flutter::EncodableValue("elapsedMs")] =
      flutter::EncodableValue(st.elapsed_ms);
  map[flutter::EncodableValue("stopReason")] =
      flutter::EncodableValue(st.stop_reason);
  map[flutter::EncodableValue("gameRunning")] =
      flutter::EncodableValue(st.game.running);
  map[flutter::EncodableValue("gamePid")] =
      flutter::EncodableValue(static_cast<int32_t>(st.game.pid));
  map[flutter::EncodableValue("clientIntegrity")] =
      st.game.client_integrity.has_value()
          ? flutter::EncodableValue(
                static_cast<int32_t>(*st.game.client_integrity))
          : flutter::EncodableValue();
  map[flutter::EncodableValue("gameIntegrity")] =
      st.game.game_integrity.has_value()
          ? flutter::EncodableValue(
                static_cast<int32_t>(*st.game.game_integrity))
          : flutter::EncodableValue();
  map[flutter::EncodableValue("integrityOk")] =
      flutter::EncodableValue(st.game.integrity_ok);
  map[flutter::EncodableValue("integrityReason")] =
      flutter::EncodableValue(st.game.integrity_reason);
  const bool elevated = st.game.client_integrity.has_value() &&
                        *st.game.client_integrity >= SECURITY_MANDATORY_HIGH_RID;
  map[flutter::EncodableValue("elevated")] = flutter::EncodableValue(elevated);
  return map;
}

void BuguPlugin::PushWinStatus() {
  if (!channel_ || !auto_player_) return;
  const bool refresh_game = !auto_player_->IsPlaying();
  channel_->InvokeMethod(
      "winStateChanged",
      std::make_unique<flutter::EncodableValue>(
          BuildWinStatusMap(refresh_game)));
}

BuguPlugin::UrlOpenResult BuguPlugin::OpenHttpsUrl(const std::string& url) const {
  const std::wstring wurl = Utf16FromUtf8(url);
  if (wurl.empty()) return UrlOpenResult::kInvalid;

  URL_COMPONENTSW parts{};
  parts.dwStructSize = sizeof(parts);
  parts.dwSchemeLength = static_cast<DWORD>(-1);
  parts.dwHostNameLength = static_cast<DWORD>(-1);
  parts.dwUserNameLength = static_cast<DWORD>(-1);
  parts.dwPasswordLength = static_cast<DWORD>(-1);

  if (!::WinHttpCrackUrl(wurl.c_str(), static_cast<DWORD>(wurl.size()), 0,
                         &parts)) {
    return UrlOpenResult::kInvalid;
  }
  if (parts.nScheme != INTERNET_SCHEME_HTTPS || parts.dwHostNameLength == 0 ||
      parts.dwUserNameLength > 0 || parts.dwPasswordLength > 0) {
    return UrlOpenResult::kInvalid;
  }
  const HINSTANCE res =
      ::ShellExecuteW(hwnd_, L"open", wurl.c_str(), nullptr, nullptr,
                      SW_SHOWNORMAL);
  return reinterpret_cast<intptr_t>(res) > 32 ? UrlOpenResult::kOpened
                                              : UrlOpenResult::kFailed;
}

bool BuguPlugin::CopyTextToClipboard(const std::string& utf8) const {
  const std::wstring wide = Utf16FromUtf8(utf8);
  if (!::OpenClipboard(hwnd_)) {
    return false;
  }
  ::EmptyClipboard();
  const size_t bytes = (wide.size() + 1) * sizeof(wchar_t);
  HGLOBAL mem = ::GlobalAlloc(GMEM_MOVEABLE, bytes);
  if (!mem) {
    ::CloseClipboard();
    return false;
  }
  bool copied = false;
  void* dst = ::GlobalLock(mem);
  if (dst) {
    ::memcpy(dst, wide.c_str(), bytes);
    ::GlobalUnlock(mem);
    copied = (::SetClipboardData(CF_UNICODETEXT, mem) != nullptr);
  }
  if (!copied) {
    ::GlobalFree(mem);
  }
  ::CloseClipboard();
  return copied;
}

bool BuguPlugin::RelaunchAsAdmin() const {
  wchar_t exe[MAX_PATH * 2]{};
  const DWORD len = ::GetModuleFileNameW(nullptr, exe,
                                         static_cast<DWORD>(std::size(exe)));
  if (len == 0) return false;
  const HINSTANCE res =
      ::ShellExecuteW(hwnd_, L"runas", exe, nullptr, nullptr, SW_SHOWNORMAL);
  if (reinterpret_cast<intptr_t>(res) > 32) {
    ::PostMessageW(hwnd_, WM_CLOSE, 0, 0);
    return true;
  }
  return false;
}

void BuguPlugin::HandleMethodCall(
    const flutter::MethodCall<flutter::EncodableValue>& call,
    std::unique_ptr<flutter::MethodResult<flutter::EncodableValue>> result) {
  const std::string& method = call.method_name();

  if (method == "initialize") {
    std::string version_name(FLUTTER_VERSION);
    const size_t plus = version_name.find('+');
    if (plus != std::string::npos) {
      version_name.resize(plus);
    }
    flutter::EncodableMap info;
    wchar_t model[128]{};
    DWORD model_size = sizeof(model);
    if (::RegGetValueW(HKEY_LOCAL_MACHINE, L"HARDWARE\\DESCRIPTION\\System\\BIOS",
                       L"SystemProductName", RRF_RT_REG_SZ, nullptr, model,
                       &model_size) == ERROR_SUCCESS) {
      info[flutter::EncodableValue("model")] =
          flutter::EncodableValue(Utf8FromUtf16(model));
    }
    info[flutter::EncodableValue("dir")] =
        flutter::EncodableValue(Utf8FromUtf16(data_dir_.c_str()));
    info[flutter::EncodableValue("localDir")] =
        flutter::EncodableValue(Utf8FromUtf16(local_dir_.c_str()));
    info[flutter::EncodableValue("version")] =
        flutter::EncodableValue(version_name);
    info[flutter::EncodableValue("code")] =
        flutter::EncodableValue(static_cast<int32_t>(FLUTTER_VERSION_BUILD));
    info[flutter::EncodableValue("link")] =
        initial_link_.has_value()
            ? flutter::EncodableValue(*initial_link_)
            : flutter::EncodableValue();
    result->Success(flutter::EncodableValue(info));
    return;
  }

  if (method == "readSession") {
    const auto raw = session_store_->Read();
    if (raw.has_value()) {
      result->Success(flutter::EncodableValue(*raw));
    } else {
      result->Success();
    }
    return;
  }

  if (method == "writeSession") {
    if (!call.arguments() || call.arguments()->IsNull()) {
      session_store_->Write(std::nullopt);
    } else if (auto* str = std::get_if<std::string>(call.arguments())) {
      session_store_->Write(*str);
    }
    result->Success();
    return;
  }

  if (method == "audioReady") {
    const std::wstring base = ExecutableDir() + L"\\data\\flutter_assets\\assets\\";
    if (audio_->LoadAssets(base + L"recorder.wav", base + L"guitar.wav")) {
      result->Success();
    } else {
      result->Error("audio", "Failed to load audio assets");
    }
    return;
  }

  if (method == "preview") {
    if (auto_player_ && auto_player_->IsPlaying()) {
      result->Error("busy", "Playback in progress");
      return;
    }
    const auto* args = std::get_if<flutter::EncodableMap>(call.arguments());
    if (!args) {
      result->Error("args", "Invalid preview arguments");
      return;
    }
    using flutter::EncodableList;
    using flutter::EncodableMap;
    using flutter::EncodableValue;
    std::vector<PreviewTrack> tracks;
    bool tiles = false;
    for (const auto& value : std::get<EncodableList>(args->at(EncodableValue("tracks")))) {
      const auto& part = std::get<EncodableMap>(value);
      const auto& instrument = std::get<std::string>(part.at(EncodableValue("instrument")));
      tiles = instrument == "music_tiles";
      PreviewTrack track{{}, instrument == "guitar",
                         AsInt(part.at(EncodableValue("volume"))) / 100.0};
      for (const auto& item : std::get<EncodableList>(part.at(EncodableValue("notes")))) {
        const auto& tuple = std::get<EncodableList>(item);
        track.notes.push_back({AsInt(tuple[0]), AsInt(tuple[1]), AsInt(tuple[2])});
      }
      tracks.push_back(std::move(track));
    }
    if (!tiles && !audio_->IsLoaded()) {
      const std::wstring base =
          ExecutableDir() + L"\\data\\flutter_assets\\assets\\";
      audio_->LoadAssets(base + L"recorder.wav", base + L"guitar.wav");
    }
    if (audio_->Play(std::move(tracks), AsInt(args->at(EncodableValue("duration"))),
                     AsBool(args->at(EncodableValue("loop"))),
                     AsInt(args->at(EncodableValue("offset"))),
                     AsInt(args->at(EncodableValue("resumeMs"))), tiles,
                     AsBool(args->at(EncodableValue("holdTiles"))))) {
      last_audio_playing_ = true;
      result->Success();
    } else {
      result->Error("audio", "Audio playback failed");
    }
    return;
  }

  if (method == "previewVolumes") {
    const auto& volumes = std::get<flutter::EncodableList>(*call.arguments());
    audio_->SetVolumes(AsInt(volumes[0]), AsInt(volumes[1]));
    result->Success();
    return;
  }

  if (method == "click") {
    const bool accent = call.arguments() ? AsBool(*call.arguments()) : false;
    if (audio_) {
      audio_->PlayClick(accent);
    }
    result->Success();
    return;
  }

  if (method == "tapTiles") {
    if (auto_player_ && auto_player_->IsPlaying()) {
      result->Error("busy", "Playback in progress");
      return;
    }
    const auto* args = std::get_if<flutter::EncodableMap>(call.arguments());
    if (!args || !audio_) {
      result->Error("args", "Invalid tapTiles arguments");
      return;
    }
    std::vector<int> keys;
    if (const auto* keys_val = MapLookup(*args, "keys")) {
      if (const auto* list = std::get_if<flutter::EncodableList>(keys_val)) {
        for (const auto& item : *list) {
          keys.push_back(AsInt(item));
        }
      }
    }
    const int duration =
        MapLookup(*args, "duration") ? AsInt(*MapLookup(*args, "duration")) : 0;
    audio_->TapTiles(keys, duration);
    result->Success();
    return;
  }

  if (method == "stepOnTiles") {
    if (!auto_player_ || !auto_player_->IsPlaying()) {
      std::map<int, int> pressed;
      if (call.arguments()) {
        if (const auto* map =
                std::get_if<flutter::EncodableMap>(call.arguments())) {
          for (const auto& [k, v] : *map) {
            pressed[AsInt(k)] = AsInt(v);
          }
        }
      }
      if (audio_) {
        audio_->StepOnTiles(pressed);
      }
    }
    result->Success();
    return;
  }

  if (method == "releaseTiles") {
    if (audio_) {
      audio_->ReleaseTiles();
    }
    result->Success();
    return;
  }

  if (method == "silence") {
    if (audio_) {
      audio_->Stop();
    }
    if (last_audio_playing_ && channel_) {
      last_audio_playing_ = false;
      channel_->InvokeMethod("position",
                             std::make_unique<flutter::EncodableValue>(-1));
    }
    result->Success();
    return;
  }

  if (method == "awake") {
    const bool keep = call.arguments() ? AsBool(*call.arguments()) : false;
    if (keep) {
      ::SetThreadExecutionState(ES_CONTINUOUS | ES_DISPLAY_REQUIRED |
                                ES_SYSTEM_REQUIRED);
    } else {
      ::SetThreadExecutionState(ES_CONTINUOUS);
    }
    result->Success();
    return;
  }

  if (method == "saveLayout" || method == "saveFile") {
    std::vector<uint8_t> bytes;
    std::string filename = "bugu-tiles.png";
    std::string ext = "png";
    if (call.arguments()) {
      if (const auto* raw =
              std::get_if<std::vector<uint8_t>>(call.arguments())) {
        bytes = *raw;
      } else if (const auto* args =
                     std::get_if<flutter::EncodableMap>(call.arguments())) {
        if (const auto* b_val = MapLookup(*args, "bytes")) {
          if (const auto* vec = std::get_if<std::vector<uint8_t>>(b_val)) {
            bytes = *vec;
          }
        }
        if (const auto* f_val = MapLookup(*args, "filename")) {
          filename = AsString(*f_val, filename);
        }
        if (const auto* e_val = MapLookup(*args, "ext")) {
          ext = AsString(*e_val, ext);
        }
      }
    }
    if (bytes.empty()) {
      result->Error("args", "Missing file bytes");
      return;
    }
    const int saved = SaveBytesWithDialog(hwnd_, bytes, filename, ext);
    if (saved < 0) {
      result->Error("save", "Failed to write file");
      return;
    }
    result->Success(flutter::EncodableValue(saved > 0));
    return;
  }

  if (method == "share") {
    const std::string text = call.arguments() ? AsString(*call.arguments()) : "";
    if (!CopyTextToClipboard(text)) {
      result->Error("clipboard", "Failed to copy to clipboard");
      return;
    }
    result->Success();
    return;
  }

  if (method == "openDataDir") {
    const HINSTANCE res =
        ::ShellExecuteW(hwnd_, L"open", local_dir_.c_str(), nullptr, nullptr,
                        SW_SHOWNORMAL);
    result->Success(
        flutter::EncodableValue(reinterpret_cast<intptr_t>(res) > 32));
    return;
  }

  if (method == "openSongApp") {
    const std::string url = call.arguments() ? AsString(*call.arguments()) : "";
    static const std::regex pattern(
        "bugu-[a-z][a-z0-9-]{1,31}://import[?]from=bugu-tunes&song_id=[a-z0-9]{8}");
    if (!std::regex_match(url, pattern)) {
      result->Success(flutter::EncodableValue(false));
      return;
    }
    const std::wstring link = Utf16FromUtf8(url);
    const HINSTANCE res = ::ShellExecuteW(hwnd_, L"open", link.c_str(),
                                          nullptr, nullptr, SW_SHOWNORMAL);
    result->Success(flutter::EncodableValue(reinterpret_cast<intptr_t>(res) > 32));
    return;
  }

  if (method == "openUrl") {
    const std::string url = call.arguments() ? AsString(*call.arguments()) : "";
    const auto open_res = OpenHttpsUrl(url);
    if (open_res == UrlOpenResult::kInvalid) {
      result->Error("url", "HTTPS required");
      return;
    }
    result->Success(flutter::EncodableValue(open_res == UrlOpenResult::kOpened));
    return;
  }

  if (method == "turnstile") {
    const auto* args = std::get_if<flutter::EncodableMap>(call.arguments());
    if (!args) {
      result->Error("args", "Invalid turnstile arguments");
      return;
    }
    const std::string url =
        MapLookup(*args, "url") ? AsString(*MapLookup(*args, "url")) : "";
    const std::string title =
        MapLookup(*args, "title") ? AsString(*MapLookup(*args, "title"))
                                  : "Verification";
    auto shared_result =
        std::shared_ptr<flutter::MethodResult<flutter::EncodableValue>>(
            std::move(result));
    ShowTurnstileDialog(
        hwnd_, Utf16FromUtf8(url), Utf16FromUtf8(title), webview_dir_,
        [shared_result](std::optional<std::string> token, std::string error) {
          if (!error.empty()) {
            shared_result->Error(error, "Turnstile verification failed");
          } else if (token.has_value()) {
            shared_result->Success(flutter::EncodableValue(*token));
          } else {
            shared_result->Success();
          }
        });
    return;
  }

  if (method == "winStatus") {
    result->Success(flutter::EncodableValue(BuildWinStatusMap()));
    return;
  }

  if (method == "winSetTrack") {
    const auto* args = std::get_if<flutter::EncodableMap>(call.arguments());
    if (!args) {
      result->Error("args", "Invalid track arguments");
      return;
    }
    std::vector<AutoPlayNote> notes;
    if (const auto* list_val = MapLookup(*args, "notes")) {
      if (const auto* list = std::get_if<flutter::EncodableList>(list_val)) {
        for (const auto& item : *list) {
          if (const auto* tuple = std::get_if<flutter::EncodableList>(&item)) {
            if (tuple->size() >= 3) {
              notes.push_back({AsInt((*tuple)[0]), AsDouble((*tuple)[1]),
                               AsDouble((*tuple)[2])});
            }
          }
        }
      }
    }
    const int bpm =
        MapLookup(*args, "bpm") ? AsInt(*MapLookup(*args, "bpm"), 90) : 90;
    const double start_beat =
        MapLookup(*args, "startBeat")
            ? AsDouble(*MapLookup(*args, "startBeat"), 0.0)
            : 0.0;
    const double total_beats =
        MapLookup(*args, "totalBeats")
            ? AsDouble(*MapLookup(*args, "totalBeats"), 0.0)
            : 0.0;
    const bool is_guitar =
        MapLookup(*args, "instrument") &&
        AsString(*MapLookup(*args, "instrument")) == "guitar";
    const bool repeat =
        MapLookup(*args, "repeat") ? AsBool(*MapLookup(*args, "repeat")) : false;

    auto_player_->SetTrack(notes, bpm, start_beat, total_beats, is_guitar,
                           repeat);
    result->Success(flutter::EncodableValue(BuildWinStatusMap()));
    return;
  }

  if (method == "winEnableInput") {
    auto_player_->EnableInput(hwnd_);
    result->Success(flutter::EncodableValue(BuildWinStatusMap()));
    return;
  }

  if (method == "winDisableInput") {
    auto_player_->DisableInput(hwnd_);
    result->Success(flutter::EncodableValue(BuildWinStatusMap()));
    return;
  }

  if (method == "winArmStart") {
    if (audio_) audio_->Stop();
    auto_player_->ArmStart();
    result->Success(flutter::EncodableValue(BuildWinStatusMap()));
    return;
  }

  if (method == "winStop") {
    auto_player_->Stop("user_stop");
    result->Success(flutter::EncodableValue(BuildWinStatusMap()));
    return;
  }

  if (method == "winRelaunchAdmin") {
    const bool launched = RelaunchAsAdmin();
    result->Success(flutter::EncodableValue(launched));
    return;
  }

  if (method == "winSetAlwaysOnTop") {
    const bool on_top = call.arguments() ? AsBool(*call.arguments()) : false;
    if (hwnd_ && ::IsWindow(hwnd_)) {
      ::SetWindowPos(hwnd_, on_top ? HWND_TOPMOST : HWND_NOTOPMOST, 0, 0, 0, 0,
                     SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }
    result->Success(flutter::EncodableValue(on_top));
    return;
  }

  if (method == "winPrepareUpdate") {
    const auto* args = std::get_if<flutter::EncodableMap>(call.arguments());
    if (!args) {
      result->Error("args", "Invalid update arguments");
      return;
    }
    const std::string zip_utf8 =
        MapLookup(*args, "zipPath") ? AsString(*MapLookup(*args, "zipPath"))
                                    : "";
    const std::string expected_sha =
        MapLookup(*args, "sha256") ? AsString(*MapLookup(*args, "sha256")) : "";
    const std::wstring zip_path = Utf16FromUtf8(zip_utf8);
    const std::wstring exe_dir = ExecutableDir();
    if (zip_path.empty() || expected_sha.empty()) {
      result->Error("args", "Missing zipPath or sha256");
      return;
    }

    auto shared_result =
        std::shared_ptr<flutter::MethodResult<flutter::EncodableValue>>(
            std::move(result));
    auto queue = ui_queue_;
    HWND target_hwnd = hwnd_;
    std::thread([zip_path, expected_sha, exe_dir, shared_result, queue,
                 target_hwnd]() {
      PreparedUpdate prepared =
          PrepareWindowsUpdate(zip_path, expected_sha, exe_dir);
      std::lock_guard<std::mutex> lock(queue->mu);
      if (!queue->alive.load()) return;
      queue->tasks.push_back([prepared = std::move(prepared), shared_result]() {
        if (!prepared.ok) {
          shared_result->Error(prepared.error_code, prepared.error_message);
          return;
        }
        flutter::EncodableMap out;
        out[flutter::EncodableValue("payloadDir")] =
            flutter::EncodableValue(Utf8FromUtf16(prepared.payload_dir.c_str()));
        out[flutter::EncodableValue("stageDir")] =
            flutter::EncodableValue(Utf8FromUtf16(prepared.stage_dir.c_str()));
        out[flutter::EncodableValue("exeDir")] =
            flutter::EncodableValue(Utf8FromUtf16(prepared.exe_dir.c_str()));
        out[flutter::EncodableValue("needsElevation")] =
            flutter::EncodableValue(prepared.needs_elevation);
        shared_result->Success(flutter::EncodableValue(out));
      });
      if (target_hwnd && ::IsWindow(target_hwnd)) {
        ::PostMessageW(target_hwnd, kMsgUiTasks, 0, 0);
      }
    }).detach();
    return;
  }

  if (method == "winApplyUpdate") {
    const auto* args = std::get_if<flutter::EncodableMap>(call.arguments());
    if (!args) {
      result->Error("args", "Invalid apply update arguments");
      return;
    }
    const std::wstring payload_dir = Utf16FromUtf8(
        MapLookup(*args, "payloadDir")
            ? AsString(*MapLookup(*args, "payloadDir"))
            : "");
    const std::wstring stage_dir = Utf16FromUtf8(
        MapLookup(*args, "stageDir") ? AsString(*MapLookup(*args, "stageDir"))
                                     : "");
    const std::wstring exe_dir = ExecutableDir();
    std::string err;
    if (!LaunchDetachedWindowsUpdate(payload_dir, stage_dir, exe_dir, &err)) {
      result->Error("apply_failed", err);
      return;
    }
    // Cleanly release hotkeys and audio before closing the window for restart.
    if (auto_player_) auto_player_->DisableInput(hwnd_);
    if (audio_) audio_->Stop();
    result->Success(flutter::EncodableValue(true));
    if (hwnd_ && ::IsWindow(hwnd_)) {
      ::PostMessageW(hwnd_, WM_CLOSE, 0, 0);
    }
    return;
  }

  result->NotImplemented();
}
