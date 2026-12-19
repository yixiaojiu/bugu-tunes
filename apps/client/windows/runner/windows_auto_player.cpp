#include "windows_auto_player.h"

#include <mmsystem.h>
#include <tlhelp32.h>

#include <algorithm>
#include <cmath>
#include <cwctype>

namespace {

constexpr WORD kKeyScanCodes[7] = {
    0x1E,  // A
    0x1F,  // S
    0x20,  // D
    0x21,  // F
    0x24,  // J
    0x25,  // K
    0x26,  // L
};

constexpr int kPlayVirtualKeys[7] = {'A', 'S', 'D', 'F', 'J', 'K', 'L'};

constexpr wchar_t kTargetExeName[] = L"petitplanet.exe";

std::wstring ToLower(const std::wstring& s) {
  std::wstring out = s;
  for (wchar_t& ch : out) {
    ch = static_cast<wchar_t>(std::towlower(ch));
  }
  return out;
}

std::wstring BaseName(const std::wstring& path) {
  const size_t pos = path.find_last_of(L"\\/");
  return pos == std::wstring::npos ? path : path.substr(pos + 1);
}

bool DefaultSendScanCode(WORD scan_code, bool down) {
  INPUT input{};
  input.type = INPUT_KEYBOARD;
  input.ki.wScan = scan_code;
  input.ki.dwFlags =
      KEYEVENTF_SCANCODE | (down ? 0 : KEYEVENTF_KEYUP);
  return ::SendInput(1, &input, sizeof(INPUT)) == 1;
}

bool DefaultCheckFocus(HWND expected_hwnd, DWORD expected_pid) {
  HWND fg = ::GetForegroundWindow();
  if (fg != expected_hwnd || fg == nullptr) {
    return false;
  }
  DWORD pid = 0;
  ::GetWindowThreadProcessId(fg, &pid);
  return pid == expected_pid && pid != 0;
}

std::optional<DWORD> ReadTokenIntegrity(HANDLE token) {
  DWORD needed = 0;
  ::GetTokenInformation(token, TokenIntegrityLevel, nullptr, 0, &needed);
  if (needed == 0) {
    return std::nullopt;
  }
  std::vector<BYTE> buffer(needed);
  if (!::GetTokenInformation(token, TokenIntegrityLevel, buffer.data(), needed,
                             &needed)) {
    return std::nullopt;
  }
  auto* label = reinterpret_cast<TOKEN_MANDATORY_LABEL*>(buffer.data());
  if (!label || !label->Label.Sid) {
    return std::nullopt;
  }
  const PUCHAR count = ::GetSidSubAuthorityCount(label->Label.Sid);
  if (!count || *count == 0) {
    return std::nullopt;
  }
  return *::GetSidSubAuthority(label->Label.Sid,
                               static_cast<DWORD>(*count - 1));
}

}  // namespace

WORD ScanCodeForKey(int key_index) {
  if (key_index < 0 || key_index >= 7) {
    return 0;
  }
  return kKeyScanCodes[key_index];
}

CompiledTrack CompileAutoPlayTrack(const std::vector<AutoPlayNote>& notes,
                                   int bpm,
                                   double start_beat,
                                   double total_beats,
                                   bool is_guitar) {
  CompiledTrack result;
  if (bpm <= 0 || total_beats <= start_beat) {
    return result;
  }
  auto beat_to_ms = [bpm, start_beat](double beat) -> int {
    return static_cast<int>(std::llround((beat - start_beat) * 60000.0 / bpm));
  };

  result.duration_ms = std::max(0, beat_to_ms(total_beats));
  if (result.duration_ms <= 0) {
    return result;
  }

  for (size_t i = 0; i < notes.size(); ++i) {
    const auto& n = notes[i];
    if (n.key < 0 || n.key >= 7) continue;
    if (n.end_beat <= start_beat) continue;
    // Match Android/Web guitar semantics: notes that started before the chosen
    // start bar are not re-strummed; recorder starts from the bar boundary.
    if (is_guitar && n.start_beat < start_beat) continue;

    const double clipped_start = std::max(n.start_beat, start_beat);
    const double clipped_end = std::min(n.end_beat, total_beats);
    if (clipped_end <= clipped_start) continue;

    const int down = std::max(0, beat_to_ms(clipped_start));
    const int end = beat_to_ms(clipped_end);
    if (end <= down) continue;

    int up = end;
    if (is_guitar) {
      const int tap = std::min(35, std::max(15, (end - down) / 2));
      up = std::min(end - 1, down + tap);
      if (up <= down) up = std::min(end, down + 1);
    } else {
      // Leave up to 30 ms gap so repeated identical keys register cleanly
      // (verified in docs/windows.md).
      const int gap = std::min(30, static_cast<int>(std::ceil((end - down) / 4.0)));
      up = std::max(down + 1, end - gap);
    }

    result.events.push_back(
        {down, n.key, true, static_cast<int>(i)});
    result.events.push_back(
        {up, n.key, false, static_cast<int>(i)});
  }

  // Sort by timestamp; key-up always precedes key-down at identical timestamps.
  std::stable_sort(
      result.events.begin(), result.events.end(),
      [](const ScheduledKeyEvent& a, const ScheduledKeyEvent& b) {
        if (a.time_ms != b.time_ms) return a.time_ms < b.time_ms;
        if (a.down != b.down) return !a.down && b.down;
        return a.key < b.key;
      });

  return result;
}

bool CheckIntegrityAllowed(std::optional<DWORD> client_level,
                           std::optional<DWORD> game_level,
                           std::string* out_reason) {
  if (!client_level.has_value() || !game_level.has_value()) {
    if (out_reason) *out_reason = "integrity_unreadable";
    return false;
  }
  if (*client_level < *game_level) {
    if (out_reason) *out_reason = "integrity_low";
    return false;
  }
  if (out_reason) out_reason->clear();
  return true;
}

WindowsAutoPlayer::WindowsAutoPlayer(StateCallback on_state_changed)
    : on_state_changed_(std::move(on_state_changed)),
      dispatcher_(DefaultSendScanCode),
      focus_checker_(DefaultCheckFocus) {}

WindowsAutoPlayer::~WindowsAutoPlayer() {
  Stop("user_stop");
}

void WindowsAutoPlayer::SetHooksForTesting(KeyDispatcher dispatcher,
                                           FocusChecker focus_checker) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (dispatcher) dispatcher_ = std::move(dispatcher);
  if (focus_checker) focus_checker_ = std::move(focus_checker);
}

void WindowsAutoPlayer::SetTrack(const std::vector<AutoPlayNote>& notes,
                                 int bpm,
                                 double start_beat,
                                 double total_beats,
                                 bool is_guitar,
                                 bool repeat) {
  const bool was_running = IsPlaying();
  if (was_running) {
    Stop("user_stop");
  }
  {
    std::lock_guard<std::mutex> lock(mutex_);
    track_ = CompileAutoPlayTrack(notes, bpm, start_beat, total_beats, is_guitar);
    repeat_ = repeat;
    total_events_ = static_cast<int>(track_.events.size());
    sent_events_ = 0;
    max_drift_ms_ = 0;
    active_note_index_ = -1;
    elapsed_ms_ = 0;
  }
  NotifyChanged();
}

bool WindowsAutoPlayer::EnableInput(HWND owner_hwnd) {
  bool registered = false;
  if (owner_hwnd != nullptr) {
    registered =
        ::RegisterHotKey(owner_hwnd, kHotkeyF8Id, MOD_NOREPEAT, VK_F8) != FALSE;
  }
  {
    std::lock_guard<std::mutex> lock(mutex_);
    input_enabled_ = true;
    hotkey_registered_ = registered;
    stop_reason_.clear();
  }
  NotifyChanged();
  return registered;
}

void WindowsAutoPlayer::DisableInput(HWND owner_hwnd) {
  Stop("user_stop");
  if (owner_hwnd != nullptr) {
    ::UnregisterHotKey(owner_hwnd, kHotkeyF8Id);
  }
  {
    std::lock_guard<std::mutex> lock(mutex_);
    input_enabled_ = false;
    hotkey_registered_ = false;
  }
  NotifyChanged();
}

bool WindowsAutoPlayer::IsInputEnabled() const {
  std::lock_guard<std::mutex> lock(mutex_);
  return input_enabled_;
}

bool WindowsAutoPlayer::IsPlaying() const {
  std::lock_guard<std::mutex> lock(mutex_);
  return phase_ == "playing";
}

bool WindowsAutoPlayer::ArmStart() {
  bool no_song = false;
  {
    std::lock_guard<std::mutex> lock(mutex_);
    if (!input_enabled_) {
      return false;
    }
    if (track_.events.empty()) {
      stop_reason_ = "no_song";
      no_song = true;
    } else if (phase_ == "playing") {
      return false;
    } else {
      phase_ = "armed";
      arm_deadline_ms_ = ::GetTickCount64() + kArmTimeoutSeconds * 1000ULL;
      arm_seconds_left_ = kArmTimeoutSeconds;
      stop_reason_.clear();
      sent_events_ = 0;
      max_drift_ms_ = 0;
      active_note_index_ = -1;
      elapsed_ms_ = 0;
    }
  }
  NotifyChanged();
  return !no_song;
}

void WindowsAutoPlayer::TickArming() {
  bool should_notify = false;
  HWND target_hwnd = nullptr;
  DWORD target_pid = 0;
  bool ready_to_start = false;

  {
    std::lock_guard<std::mutex> lock(mutex_);
    if (phase_ != "armed") {
      return;
    }
    const ULONGLONG now = ::GetTickCount64();
    if (now >= arm_deadline_ms_) {
      phase_ = "idle";
      arm_seconds_left_ = 0;
      stop_reason_ = "timeout";
      should_notify = true;
    } else {
      const int left =
          static_cast<int>((arm_deadline_ms_ - now + 999ULL) / 1000ULL);
      if (left != arm_seconds_left_) {
        arm_seconds_left_ = left;
        should_notify = true;
      }
      HWND fg = ::GetForegroundWindow();
      if (IsWindowTargetGame(fg, &target_pid)) {
        if (AreModifierAndPlayKeysReleased()) {
          target_hwnd = fg;
          ready_to_start = true;
        }
      }
    }
  }

  if (ready_to_start) {
    StartForWindow(target_hwnd, target_pid, false);
  } else if (should_notify) {
    NotifyChanged();
  }
}

void WindowsAutoPlayer::HandleHotkeyF8() {
  std::string current_phase;
  bool enabled = false;
  {
    std::lock_guard<std::mutex> lock(mutex_);
    current_phase = phase_;
    enabled = input_enabled_;
  }
  if (current_phase == "playing" || current_phase == "armed") {
    Stop("hotkey");
    return;
  }
  if (!enabled) {
    return;
  }

  HWND fg = ::GetForegroundWindow();
  DWORD pid = 0;
  if (!IsWindowTargetGame(fg, &pid)) {
    {
      std::lock_guard<std::mutex> lock(mutex_);
      stop_reason_ = "wrong_window";
    }
    NotifyChanged();
    return;
  }
  if (!AreModifierAndPlayKeysReleased()) {
    {
      std::lock_guard<std::mutex> lock(mutex_);
      stop_reason_ = "keys_held";
    }
    NotifyChanged();
    return;
  }
  StartForWindow(fg, pid, false);
}

void WindowsAutoPlayer::Stop(const std::string& reason) {
  stop_requested_.store(true);
  generation_.fetch_add(1);
  if (worker_.joinable()) {
    worker_.join();
  }
  {
    std::lock_guard<std::mutex> lock(mutex_);
    const bool was_active = (phase_ != "idle");
    phase_ = "idle";
    arm_seconds_left_ = 0;
    active_note_index_ = -1;
    if (was_active && !reason.empty()) {
      stop_reason_ = reason;
    }
  }
  NotifyChanged();
}

bool WindowsAutoPlayer::StartForWindow(HWND target_hwnd,
                                       DWORD target_pid,
                                       bool skip_os_checks) {
  if (!skip_os_checks) {
    const auto client_il = GetCurrentProcessIntegrityLevel();
    const auto game_il = GetProcessIntegrityLevel(target_pid);
    std::string reason;
    if (!CheckIntegrityAllowed(client_il, game_il, &reason)) {
      {
        std::lock_guard<std::mutex> lock(mutex_);
        phase_ = "idle";
        arm_seconds_left_ = 0;
        stop_reason_ = reason;
      }
      NotifyChanged();
      return false;
    }
  }

  // Ensure any previous worker has exited cleanly.
  stop_requested_.store(true);
  generation_.fetch_add(1);
  if (worker_.joinable()) {
    worker_.join();
  }

  CompiledTrack track_copy;
  bool repeat_copy = false;
  bool empty_track = false;
  {
    std::lock_guard<std::mutex> lock(mutex_);
    if (track_.events.empty()) {
      phase_ = "idle";
      stop_reason_ = "no_song";
      empty_track = true;
    } else {
      track_copy = track_;
      repeat_copy = repeat_;
      phase_ = "playing";
      arm_seconds_left_ = 0;
      sent_events_ = 0;
      total_events_ = static_cast<int>(track_copy.events.size());
      max_drift_ms_ = 0;
      active_note_index_ = -1;
      elapsed_ms_ = 0;
      stop_reason_.clear();
    }
  }
  if (empty_track) {
    NotifyChanged();
    return false;
  }

  stop_requested_.store(false);
  const uint64_t gen = generation_.fetch_add(1) + 1;
  worker_ = std::thread(&WindowsAutoPlayer::PlaybackLoop, this, gen,
                        std::move(track_copy), repeat_copy, target_hwnd,
                        target_pid, skip_os_checks);
  NotifyChanged();
  return true;
}

void WindowsAutoPlayer::PlaybackLoop(uint64_t generation,
                                     CompiledTrack track,
                                     bool repeat,
                                     HWND target_hwnd,
                                     DWORD target_pid,
                                     bool skip_os_checks) {
  ::timeBeginPeriod(1);
  LARGE_INTEGER freq{};
  ::QueryPerformanceFrequency(&freq);

  std::array<bool, 7> held{};
  std::string finish_reason = "completed";
  int last_reported_note = -1;
  ULONGLONG last_notify_tick = ::GetTickCount64();

  auto check_focus = [&]() -> bool {
    FocusChecker checker;
    {
      std::lock_guard<std::mutex> lock(mutex_);
      checker = focus_checker_;
    }
    return checker ? checker(target_hwnd, target_pid) : true;
  };

  auto now_ms_from = [&](LARGE_INTEGER start) -> double {
    LARGE_INTEGER cur{};
    ::QueryPerformanceCounter(&cur);
    return static_cast<double>(cur.QuadPart - start.QuadPart) * 1000.0 /
           static_cast<double>(freq.QuadPart);
  };

  bool first_cycle = true;
  do {
    if (!first_cycle) {
      {
        std::lock_guard<std::mutex> lock(mutex_);
        sent_events_ = 0;
        active_note_index_ = -1;
        elapsed_ms_ = 0;
      }
      last_reported_note = -1;
      NotifyChanged();
    }
    first_cycle = false;

    LARGE_INTEGER cycle_start{};
    ::QueryPerformanceCounter(&cycle_start);

    for (size_t idx = 0; idx < track.events.size(); ++idx) {
      const auto& ev = track.events[idx];

      // Wait until ev.time_ms while continuously checking stop & focus.
      while (true) {
        if (stop_requested_.load() || generation_.load() != generation) {
          finish_reason = "user_stop";
          goto done;
        }
        if (!check_focus()) {
          finish_reason = "focus_lost";
          goto done;
        }
        const double elapsed = now_ms_from(cycle_start);
        const double remaining = static_cast<double>(ev.time_ms) - elapsed;
        if (remaining <= 0.5) {
          break;
        }
        const DWORD sleep_ms =
            remaining > 16.0 ? 12 : (remaining > 3.0 ? 1 : 0);
        if (sleep_ms > 0) {
          ::Sleep(sleep_ms);
        } else {
          ::SwitchToThread();
        }
      }

      if (stop_requested_.load() || generation_.load() != generation) {
        finish_reason = "user_stop";
        goto done;
      }
      if (!check_focus()) {
        finish_reason = "focus_lost";
        goto done;
      }

      const double actual_ms = now_ms_from(cycle_start);
      const int drift =
          std::max(0, static_cast<int>(std::llround(actual_ms - ev.time_ms)));
      if (drift > kMaxDriftMs) {
        {
          std::lock_guard<std::mutex> lock(mutex_);
          max_drift_ms_ = std::max(max_drift_ms_, drift);
        }
        finish_reason = "drift_exceeded";
        goto done;
      }

      const WORD sc = ScanCodeForKey(ev.key);
      if (!DispatchScanCode(sc, ev.down)) {
        finish_reason = "send_failed";
        goto done;
      }
      if (ev.key >= 0 && ev.key < 7) {
        held[static_cast<size_t>(ev.key)] = ev.down;
      }

      bool notify = false;
      {
        std::lock_guard<std::mutex> lock(mutex_);
        sent_events_++;
        max_drift_ms_ = std::max(max_drift_ms_, drift);
        elapsed_ms_ = static_cast<int>(actual_ms);
        if (ev.down) {
          active_note_index_ = ev.note_index;
        }
        const ULONGLONG tick = ::GetTickCount64();
        if (ev.note_index != last_reported_note || tick - last_notify_tick >= 120) {
          last_reported_note = ev.note_index;
          last_notify_tick = tick;
          notify = true;
        }
      }
      if (notify) {
        NotifyChanged();
      }
    }

    // Wait out tail of bar before finishing or repeating.
    while (true) {
      if (stop_requested_.load() || generation_.load() != generation) {
        finish_reason = "user_stop";
        goto done;
      }
      if (!check_focus()) {
        finish_reason = "focus_lost";
        goto done;
      }
      const double elapsed = now_ms_from(cycle_start);
      if (elapsed >= static_cast<double>(track.duration_ms)) {
        break;
      }
      ::Sleep(10);
    }
  } while (repeat);

done:
  ReleaseHeldKeys(&held);
  ::timeEndPeriod(1);

  if (generation_.load() == generation) {
    {
      std::lock_guard<std::mutex> lock(mutex_);
      phase_ = "idle";
      active_note_index_ = -1;
      stop_reason_ = finish_reason;
    }
    NotifyChanged();
  }
}

void WindowsAutoPlayer::ReleaseHeldKeys(std::array<bool, 7>* held) {
  for (int i = 0; i < 7; ++i) {
    if ((*held)[static_cast<size_t>(i)]) {
      DispatchScanCode(ScanCodeForKey(i), false);
      (*held)[static_cast<size_t>(i)] = false;
    }
  }
}

bool WindowsAutoPlayer::DispatchScanCode(WORD scan_code, bool down) {
  KeyDispatcher fn;
  {
    std::lock_guard<std::mutex> lock(mutex_);
    fn = dispatcher_;
  }
  return fn ? fn(scan_code, down) : false;
}

void WindowsAutoPlayer::NotifyChanged() {
  if (on_state_changed_) {
    on_state_changed_();
  }
}

AutoPlayStatus WindowsAutoPlayer::GetStatus(bool refresh_game) const {
  AutoPlayStatus status;
  bool should_probe = refresh_game;
  const ULONGLONG now = ::GetTickCount64();
  {
    std::lock_guard<std::mutex> lock(mutex_);
    status.input_enabled = input_enabled_;
    status.hotkey_registered = hotkey_registered_;
    status.phase = phase_;
    status.arm_seconds_left = arm_seconds_left_;
    status.sent_events = sent_events_;
    status.total_events = total_events_;
    status.max_drift_ms = max_drift_ms_;
    status.active_note_index = active_note_index_;
    status.elapsed_ms = elapsed_ms_;
    status.stop_reason = stop_reason_;
    if (!should_probe) {
      if (cached_game_tick_ == 0 || now - cached_game_tick_ >= 1500ULL) {
        should_probe = true;
      } else {
        status.game = cached_game_;
      }
    }
  }
  if (should_probe) {
    const GameProcessSnapshot fresh = ProbeGameProcess();
    {
      std::lock_guard<std::mutex> lock(mutex_);
      cached_game_ = fresh;
      cached_game_tick_ = now;
    }
    status.game = fresh;
  }
  return status;
}

std::optional<DWORD> WindowsAutoPlayer::GetCurrentProcessIntegrityLevel() {
  HANDLE token = nullptr;
  if (!::OpenProcessToken(::GetCurrentProcess(), TOKEN_QUERY, &token)) {
    return std::nullopt;
  }
  auto level = ReadTokenIntegrity(token);
  ::CloseHandle(token);
  return level;
}

std::optional<DWORD> WindowsAutoPlayer::GetProcessIntegrityLevel(DWORD pid) {
  if (pid == 0) return std::nullopt;
  HANDLE proc = ::OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
  if (!proc) {
    return std::nullopt;
  }
  HANDLE token = nullptr;
  std::optional<DWORD> level;
  if (::OpenProcessToken(proc, TOKEN_QUERY, &token)) {
    level = ReadTokenIntegrity(token);
    ::CloseHandle(token);
  }
  ::CloseHandle(proc);
  return level;
}

bool WindowsAutoPlayer::IsWindowTargetGame(HWND hwnd, DWORD* out_pid) {
  if (!hwnd) return false;
  DWORD pid = 0;
  ::GetWindowThreadProcessId(hwnd, &pid);
  if (pid == 0) return false;

  HANDLE proc = ::OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
  if (!proc) {
    return false;
  }
  wchar_t path[MAX_PATH * 2]{};
  DWORD len = static_cast<DWORD>(std::size(path));
  const bool ok =
      ::QueryFullProcessImageNameW(proc, 0, path, &len) != FALSE;
  ::CloseHandle(proc);
  if (!ok) return false;

  if (ToLower(BaseName(std::wstring(path, len))) == kTargetExeName) {
    if (out_pid) *out_pid = pid;
    return true;
  }
  return false;
}

GameProcessSnapshot WindowsAutoPlayer::ProbeGameProcess() {
  GameProcessSnapshot snap;
  snap.client_integrity = GetCurrentProcessIntegrityLevel();

  HANDLE snapshot = ::CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  if (snapshot != INVALID_HANDLE_VALUE) {
    PROCESSENTRY32W entry{};
    entry.dwSize = sizeof(entry);
    if (::Process32FirstW(snapshot, &entry)) {
      do {
        if (ToLower(std::wstring(entry.szExeFile)) == kTargetExeName) {
          snap.running = true;
          snap.pid = entry.th32ProcessID;
          snap.game_integrity = GetProcessIntegrityLevel(snap.pid);
          snap.integrity_ok = CheckIntegrityAllowed(
              snap.client_integrity, snap.game_integrity,
              &snap.integrity_reason);
          break;
        }
      } while (::Process32NextW(snapshot, &entry));
    }
    ::CloseHandle(snapshot);
  }

  return snap;
}

bool WindowsAutoPlayer::AreModifierAndPlayKeysReleased() {
  static constexpr int kModifiers[] = {
      VK_SHIFT, VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN,
  };
  for (int vk : kModifiers) {
    if ((::GetAsyncKeyState(vk) & 0x8000) != 0) {
      return false;
    }
  }
  for (int vk : kPlayVirtualKeys) {
    if ((::GetAsyncKeyState(vk) & 0x8000) != 0) {
      return false;
    }
  }
  return true;
}
