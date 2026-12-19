#include <windows.h>

#include <atomic>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "session_store.h"
#include "windows_auto_player.h"
#include "windows_updater.h"

namespace {

int g_failures = 0;

void Expect(bool condition, const char* expr, int line) {
  if (!condition) {
    std::fprintf(stderr, "[FAIL] line %d: %s\n", line, expr);
    ++g_failures;
  }
}

#define EXPECT(expr) Expect((expr), #expr, __LINE__)

void TestScanCodes() {
  EXPECT(ScanCodeForKey(0) == 0x1E);  // A
  EXPECT(ScanCodeForKey(1) == 0x1F);  // S
  EXPECT(ScanCodeForKey(2) == 0x20);  // D
  EXPECT(ScanCodeForKey(3) == 0x21);  // F
  EXPECT(ScanCodeForKey(4) == 0x24);  // J
  EXPECT(ScanCodeForKey(5) == 0x25);  // K
  EXPECT(ScanCodeForKey(6) == 0x26);  // L
  EXPECT(ScanCodeForKey(-1) == 0);
  EXPECT(ScanCodeForKey(7) == 0);
}

void TestCompileRecorderProbe() {
  // Exact docs/windows.md probe: A A 0 [SD] | F - J K L at 120 BPM (9 beats = 4500ms).
  const std::vector<AutoPlayNote> notes = {
      {0, 0.0, 1.0},  // A
      {0, 1.0, 2.0},  // A
      {1, 3.0, 3.5},  // S
      {2, 3.5, 4.0},  // D
      {3, 4.0, 6.0},  // F -
      {4, 6.0, 7.0},  // J
      {5, 7.0, 8.0},  // K
      {6, 8.0, 9.0},  // L
  };
  const CompiledTrack track =
      CompileAutoPlayTrack(notes, 120, 0.0, 9.0, /*is_guitar=*/false);
  EXPECT(track.duration_ms == 4500);
  EXPECT(track.events.size() == 16);
  // First A: 0 -> 470ms (30ms gap before second A at 500ms)
  EXPECT(track.events[0].time_ms == 0 && track.events[0].key == 0 && track.events[0].down);
  EXPECT(track.events[1].time_ms == 470 && track.events[1].key == 0 && !track.events[1].down);
  // Second A: 500 -> 970ms
  EXPECT(track.events[2].time_ms == 500 && track.events[2].key == 0 && track.events[2].down);
  EXPECT(track.events[3].time_ms == 970 && track.events[3].key == 0 && !track.events[3].down);
  // S & D: 1500->1720, 1750->1970
  EXPECT(track.events[4].time_ms == 1500 && track.events[4].key == 1 && track.events[4].down);
  EXPECT(track.events[5].time_ms == 1720 && track.events[5].key == 1 && !track.events[5].down);
  EXPECT(track.events[6].time_ms == 1750 && track.events[6].key == 2 && track.events[6].down);
  EXPECT(track.events[7].time_ms == 1970 && track.events[7].key == 2 && !track.events[7].down);
  // F -: 2000 -> 2970ms (held ~970ms)
  EXPECT(track.events[8].time_ms == 2000 && track.events[8].key == 3 && track.events[8].down);
  EXPECT(track.events[9].time_ms == 2970 && track.events[9].key == 3 && !track.events[9].down);
}

void TestCompileGuitarStartBar() {
  // Guitar skips notes that began before start_beat (no re-strum on tie) and uses short tap.
  const std::vector<AutoPlayNote> notes = {
      {0, 2.0, 5.0},  // started before bar 2 (beat 4), ends inside bar 2 -> skipped
      {3, 5.0, 7.0},  // starts at beat 5 -> tapped at 500ms
  };
  const CompiledTrack track =
      CompileAutoPlayTrack(notes, 120, 4.0, 8.0, /*is_guitar=*/true);
  EXPECT(track.duration_ms == 2000);
  EXPECT(track.events.size() == 2);
  EXPECT(track.events[0].time_ms == 500 && track.events[0].key == 3 && track.events[0].down);
  EXPECT(track.events[1].time_ms == 535 && track.events[1].key == 3 && !track.events[1].down);
}

void TestIntegrityCheck() {
  std::string reason;
  EXPECT(CheckIntegrityAllowed(0x2000, 0x2000, &reason) && reason.empty());
  EXPECT(CheckIntegrityAllowed(0x3000, 0x3000, &reason) && reason.empty());
  EXPECT(CheckIntegrityAllowed(0x3000, 0x2000, &reason) && reason.empty());
  EXPECT(!CheckIntegrityAllowed(0x2000, 0x3000, &reason) && reason == "integrity_low");
  EXPECT(!CheckIntegrityAllowed(0x2000, std::nullopt, &reason) && reason == "integrity_unreadable");
  EXPECT(!CheckIntegrityAllowed(std::nullopt, 0x2000, &reason) && reason == "integrity_unreadable");
}

void TestFocusLossReleasesHeldKey() {
  std::mutex log_mu;
  std::vector<std::pair<WORD, bool>> dispatched;
  std::atomic<bool> focused{true};

  WindowsAutoPlayer player;
  player.SetHooksForTesting(
      [&](WORD sc, bool down) {
        {
          std::lock_guard<std::mutex> lock(log_mu);
          dispatched.push_back({sc, down});
        }
        if (down) {
          // Immediately simulate focus loss right after key A is pressed.
          focused.store(false);
        }
        return true;
      },
      [&](HWND, DWORD) { return focused.load(); });

  player.SetTrack({{0, 0.0, 2.0}}, 120, 0.0, 2.0, false, false);
  EXPECT(player.StartForWindow(reinterpret_cast<HWND>(1), 42, true));

  for (int i = 0; i < 100 && player.IsPlaying(); ++i) {
    ::Sleep(10);
  }
  const AutoPlayStatus st = player.GetStatus();
  EXPECT(st.phase == "idle");
  EXPECT(st.stop_reason == "focus_lost");

  std::lock_guard<std::mutex> lock(log_mu);
  EXPECT(dispatched.size() == 2);
  EXPECT(dispatched[0].first == 0x1E && dispatched[0].second == true);
  EXPECT(dispatched[1].first == 0x1E && dispatched[1].second == false);
}

void TestNormalCompletion() {
  std::mutex log_mu;
  std::vector<std::pair<WORD, bool>> dispatched;
  WindowsAutoPlayer player;
  player.SetHooksForTesting(
      [&](WORD sc, bool down) {
        std::lock_guard<std::mutex> lock(log_mu);
        dispatched.push_back({sc, down});
        return true;
      },
      [](HWND, DWORD) { return true; });

  // Two short notes at 600 BPM (100ms per beat, total 200ms).
  player.SetTrack({{0, 0.0, 1.0}, {4, 1.0, 2.0}}, 600, 0.0, 2.0, false, false);
  EXPECT(player.StartForWindow(reinterpret_cast<HWND>(1), 42, true));
  for (int i = 0; i < 100 && player.IsPlaying(); ++i) {
    ::Sleep(10);
  }
  const AutoPlayStatus st = player.GetStatus();
  EXPECT(st.phase == "idle");
  EXPECT(st.stop_reason == "completed");
  EXPECT(st.sent_events == 4);

  std::lock_guard<std::mutex> lock(log_mu);
  EXPECT(dispatched.size() == 4);
  EXPECT(dispatched[0].first == 0x1E && dispatched[0].second == true);
  EXPECT(dispatched[1].first == 0x1E && dispatched[1].second == false);
  EXPECT(dispatched[2].first == 0x24 && dispatched[2].second == true);
  EXPECT(dispatched[3].first == 0x24 && dispatched[3].second == false);
}

void TestDpapiSessionRoundTrip() {
  wchar_t temp[MAX_PATH]{};
  ::GetTempPathW(MAX_PATH, temp);
  const std::wstring dir = std::wstring(temp) + L"bugu_tunes_dpapi_test";
  std::error_code ec;
  std::filesystem::create_directories(dir, ec);

  SessionStore store(dir);
  EXPECT(!store.Read().has_value());

  const std::string payload = R"({"token":"secret-tok","id":"u1","name":"tester","until":9999999999999})";
  EXPECT(store.Write(payload));
  const auto restored = store.Read();
  EXPECT(restored.has_value() && *restored == payload);

  EXPECT(store.Write(std::nullopt));
  EXPECT(!store.Read().has_value());

  std::filesystem::remove_all(dir, ec);
}

void TestRepeatResetsSentCounter() {
  std::atomic<int> total_dispatches{0};
  WindowsAutoPlayer player;
  player.SetHooksForTesting(
      [&](WORD, bool) {
        total_dispatches.fetch_add(1);
        return true;
      },
      [](HWND, DWORD) { return true; });

  // Single short note at 600 BPM (100ms total, 2 events per cycle), repeat = true.
  player.SetTrack({{0, 0.0, 1.0}}, 600, 0.0, 1.0, false, true);
  EXPECT(player.StartForWindow(reinterpret_cast<HWND>(1), 42, true));
  for (int i = 0; i < 80 && total_dispatches.load() < 4; ++i) {
    ::Sleep(10);
  }
  const AutoPlayStatus mid = player.GetStatus(false);
  EXPECT(mid.sent_events <= mid.total_events);
  player.Stop("user_stop");
  EXPECT(total_dispatches.load() >= 4);
}

void TestWindowsUpdaterHelpers() {
  EXPECT(IsValidSha256Hex(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
  EXPECT(!IsValidSha256Hex("BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD"));
  EXPECT(!IsValidSha256Hex("short"));
  EXPECT(EscapePowerShellSingleQuoted(L"C:\\Users\\O'Neil\\Bugu") ==
         L"C:\\Users\\O''Neil\\Bugu");

  wchar_t tmp[MAX_PATH]{};
  ::GetTempPathW(MAX_PATH, tmp);
  const std::filesystem::path root =
      std::filesystem::path(tmp) /
      (L"BuguTunesUpdaterTest_" + std::to_wstring(::GetTickCount64()));
  std::error_code ec;
  std::filesystem::create_directories(root, ec);

  // Known SHA-256 vector for "abc".
  const auto abc_file = root / L"abc.bin";
  {
    std::ofstream out(abc_file, std::ios::binary);
    out.write("abc", 3);
  }
  const auto digest = ComputeFileSha256(abc_file.wstring());
  EXPECT(digest.has_value() &&
         *digest ==
             "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");

  // Flat archive layout.
  const auto flat_dir = root / L"flat";
  std::filesystem::create_directories(flat_dir, ec);
  {
    std::ofstream out(flat_dir / L"bugu_tunes.exe", std::ios::binary);
    out << "MZ";
  }
  const auto flat_res = ResolveUpdatePayloadDir(flat_dir.wstring());
  EXPECT(flat_res.has_value() && *flat_res == flat_dir.wstring());

  // Single nested wrapper directory layout.
  const auto nested_dir = root / L"nested";
  const auto inner_dir = nested_dir / L"bugu-tunes-0.3.0-windows-x64";
  std::filesystem::create_directories(inner_dir, ec);
  {
    std::ofstream out(inner_dir / L"bugu_tunes.exe", std::ios::binary);
    out << "MZ";
  }
  const auto nested_res = ResolveUpdatePayloadDir(nested_dir.wstring());
  EXPECT(nested_res.has_value() && *nested_res == inner_dir.wstring());

  // Invalid archive without bugu_tunes.exe.
  const auto bad_dir = root / L"bad";
  std::filesystem::create_directories(bad_dir, ec);
  EXPECT(!ResolveUpdatePayloadDir(bad_dir.wstring()).has_value());

  // Update script safety invariants: UTF-8 BOM, preserve user_data, never /MIR or /PURGE.
  const std::string script = BuildUpdateScriptUtf8(
      12345, L"C:\\Temp\\stage\\extracted", L"D:\\Bugu's App", L"C:\\Temp\\stage");
  EXPECT(script.size() >= 3 && static_cast<unsigned char>(script[0]) == 0xEF &&
         static_cast<unsigned char>(script[1]) == 0xBB &&
         static_cast<unsigned char>(script[2]) == 0xBF);
  EXPECT(script.find("/XD user_data") != std::string::npos);
  EXPECT(script.find("/MIR") == std::string::npos);
  EXPECT(script.find("/PURGE") == std::string::npos);
  EXPECT(script.find("D:\\Bugu''s App") != std::string::npos);

  std::filesystem::remove_all(root, ec);
}

}  // namespace

int main() {
  TestScanCodes();
  TestCompileRecorderProbe();
  TestCompileGuitarStartBar();
  TestIntegrityCheck();
  TestFocusLossReleasesHeldKey();
  TestNormalCompletion();
  TestRepeatResetsSentCounter();
  TestDpapiSessionRoundTrip();
  TestWindowsUpdaterHelpers();

  if (g_failures == 0) {
    std::printf("All Windows native C++ tests passed!\n");
    return 0;
  }
  std::fprintf(stderr, "%d test(s) failed.\n", g_failures);
  return 1;
}
