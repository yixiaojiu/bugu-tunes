#ifndef RUNNER_WINDOWS_AUTO_PLAYER_H_
#define RUNNER_WINDOWS_AUTO_PLAYER_H_

#include <windows.h>

#include <array>
#include <atomic>
#include <cstdint>
#include <functional>
#include <mutex>
#include <optional>
#include <string>
#include <thread>
#include <vector>

struct AutoPlayNote {
  int key;           // 0..6 (A, S, D, F, J, K, L)
  double start_beat; // beat index from song start
  double end_beat;   // beat index from song start
};

struct ScheduledKeyEvent {
  int time_ms;
  int key;        // 0..6
  bool down;      // true = key down, false = key up
  int note_index; // index in original song notes (for UI highlight)
};

struct CompiledTrack {
  std::vector<ScheduledKeyEvent> events;
  int duration_ms = 0;
};

struct GameProcessSnapshot {
  bool running = false;
  DWORD pid = 0;
  std::optional<DWORD> game_integrity;
  std::optional<DWORD> client_integrity;
  bool integrity_ok = false;
  std::string integrity_reason; // "", "integrity_low", "integrity_unreadable"
};

struct AutoPlayStatus {
  bool input_enabled = false;
  bool hotkey_registered = false;
  std::string phase = "idle"; // "idle" | "armed" | "playing"
  int arm_seconds_left = 0;
  int sent_events = 0;
  int total_events = 0;
  int max_drift_ms = 0;
  int active_note_index = -1;
  int elapsed_ms = 0;
  std::string stop_reason; // "", "completed", "hotkey", "focus_lost",
                           // "drift_exceeded", "integrity_low",
                           // "integrity_unreadable", "wrong_window",
                           // "keys_held", "timeout", "user_stop",
                           // "send_failed", "no_song"
  GameProcessSnapshot game;
};

// Pure helpers (unit-tested directly without OS side effects).
WORD ScanCodeForKey(int key_index);
CompiledTrack CompileAutoPlayTrack(const std::vector<AutoPlayNote>& notes,
                                   int bpm,
                                   double start_beat,
                                   double total_beats,
                                   bool is_guitar);
bool CheckIntegrityAllowed(std::optional<DWORD> client_level,
                           std::optional<DWORD> game_level,
                           std::string* out_reason);

// Foreground SendInput auto-player implementing docs/windows.md.
class WindowsAutoPlayer {
 public:
  static constexpr int kHotkeyF8Id = 0x4247;
  static constexpr int kMaxDriftMs = 100;
  static constexpr int kArmTimeoutSeconds = 15;

  using KeyDispatcher = std::function<bool(WORD scan_code, bool down)>;
  using FocusChecker = std::function<bool(HWND expected_hwnd, DWORD expected_pid)>;
  using StateCallback = std::function<void()>;

  explicit WindowsAutoPlayer(StateCallback on_state_changed = nullptr);
  ~WindowsAutoPlayer();

  void SetHooksForTesting(KeyDispatcher dispatcher, FocusChecker focus_checker);

  void SetTrack(const std::vector<AutoPlayNote>& notes,
                int bpm,
                double start_beat,
                double total_beats,
                bool is_guitar,
                bool repeat);

  bool EnableInput(HWND owner_hwnd);
  void DisableInput(HWND owner_hwnd);
  bool IsInputEnabled() const;
  bool IsPlaying() const;

  // Arms 15-second switch-to-game countdown.
  bool ArmStart();
  // Called every ~100ms on UI thread while armed or to poll game status.
  void TickArming();
  // Called on UI thread when WM_HOTKEY (F8) arrives.
  void HandleHotkeyF8();
  // Immediately stops armed or playing state and releases held keys.
  void Stop(const std::string& reason = "user_stop");

  // Directly runs playback against a known HWND/PID (used by tests and internal start).
  bool StartForWindow(HWND target_hwnd, DWORD target_pid, bool skip_os_checks = false);

  AutoPlayStatus GetStatus(bool refresh_game = true) const;
  static GameProcessSnapshot ProbeGameProcess();
  static bool IsWindowTargetGame(HWND hwnd, DWORD* out_pid);
  static std::optional<DWORD> GetCurrentProcessIntegrityLevel();
  static std::optional<DWORD> GetProcessIntegrityLevel(DWORD pid);
  static bool AreModifierAndPlayKeysReleased();

 private:
  void PlaybackLoop(uint64_t generation,
                    CompiledTrack track,
                    bool repeat,
                    HWND target_hwnd,
                    DWORD target_pid,
                    bool skip_os_checks);
  void ReleaseHeldKeys(std::array<bool, 7>* held);
  bool DispatchScanCode(WORD scan_code, bool down);
  void NotifyChanged();

  StateCallback on_state_changed_;
  KeyDispatcher dispatcher_;
  FocusChecker focus_checker_;

  mutable std::mutex mutex_;
  CompiledTrack track_;
  bool repeat_ = false;
  bool input_enabled_ = false;
  bool hotkey_registered_ = false;
  std::string phase_ = "idle";
  ULONGLONG arm_deadline_ms_ = 0;
  int arm_seconds_left_ = 0;
  int sent_events_ = 0;
  int total_events_ = 0;
  int max_drift_ms_ = 0;
  int active_note_index_ = -1;
  int elapsed_ms_ = 0;
  std::string stop_reason_;
  mutable GameProcessSnapshot cached_game_;
  mutable ULONGLONG cached_game_tick_ = 0;

  std::atomic<uint64_t> generation_{0};
  std::atomic<bool> stop_requested_{false};
  std::thread worker_;
};

#endif  // RUNNER_WINDOWS_AUTO_PLAYER_H_
