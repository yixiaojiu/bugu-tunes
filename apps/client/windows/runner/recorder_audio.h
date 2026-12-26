#ifndef RUNNER_RECORDER_AUDIO_H_
#define RUNNER_RECORDER_AUDIO_H_

#include <windows.h>
#include <mmsystem.h>

#include <atomic>
#include <cstdint>
#include <deque>
#include <map>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

struct PreviewNote {
  int key;
  int start_ms;
  int end_ms;
};

struct PreviewTrack {
  std::vector<PreviewNote> notes;
  bool guitar;
  double gain;
  size_t index = 0;

  double Sample(int time, const std::vector<int16_t>& pcm, double target);
};

struct TileEvent {
  std::map<int, int> keys;
  bool tap = false;
  int duration_ms = 0;
};

// 24 kHz 16-bit mono PCM synthesizer matching Android RecorderAudio.kt and Web Audio.
class RecorderAudio {
 public:
  RecorderAudio();
  ~RecorderAudio();

  bool LoadAssets(const std::wstring& recorder_wav,
                  const std::wstring& guitar_wav);
  bool IsLoaded() const { return loaded_; }

  bool Play(std::vector<PreviewTrack> tracks,
            int duration_ms,
            bool loop,
            int offset_ms,
            int resume_ms,
            bool tiles,
            bool hold_tiles);
  void SetVolumes(int first, int second);
  void StepOnTiles(const std::map<int, int>& pressed);
  void TapTiles(const std::vector<int>& keys, int duration_ms);
  void ReleaseTiles();
  void PlayClick(bool accent);
  void Stop();

  // Returns current playback position in ms, or -1 if stopped.
  // Sets *just_finished = true once when a non-looping preview naturally ends.
  int CurrentPositionMs(bool* just_finished = nullptr);
  bool IsPlaying() const { return playing_.load(); }

 private:
  static bool LoadPcm(const std::wstring& path,
                      size_t expected_frames_per_note,
                      std::vector<int16_t>* out);
  void EnqueueTileEvent(TileEvent event);
  void WorkerLoop(uint64_t generation,
                  std::vector<PreviewTrack> tracks,
                  int duration_ms,
                  bool loop,
                  int resume_ms,
                  bool tiles,
                  bool hold_tiles);
  void LiveTileLoop(uint64_t generation);

  std::vector<int16_t> flute_;
  std::vector<int16_t> chords_;
  std::vector<uint8_t> click_accent_wav_;
  std::vector<uint8_t> click_normal_wav_;
  bool loaded_ = false;

  std::mutex wave_mutex_;
  std::mutex live_mu_;
  std::deque<TileEvent> tile_queue_;
  HWAVEOUT wave_out_ = nullptr;
  HANDLE wave_event_ = nullptr;
  std::thread worker_;

  std::atomic<uint64_t> generation_{0};
  std::atomic<bool> playing_{false};
  std::atomic<bool> live_mode_{false};
  std::atomic<bool> completed_pending_{false};
  std::atomic<int> offset_ms_{0};
  std::atomic<int> resume_ms_{0};
  std::atomic<double> volumes_[2];
  std::atomic<int> length_frames_{0};
  std::atomic<bool> loop_{false};
  std::atomic<bool> tiles_released_{false};
};

#endif  // RUNNER_RECORDER_AUDIO_H_
