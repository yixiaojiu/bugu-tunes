#include "recorder_audio.h"

#include <algorithm>
#include <climits>
#include <cmath>
#include <fstream>
#include <utility>

namespace {

constexpr int kSampleRate = 24000;
constexpr size_t kFluteFrames = 38400;
constexpr size_t kGuitarFrames = 67200;
constexpr size_t kFluteLoopStart = 9600;
constexpr size_t kFluteLoopEnd = 37440;
constexpr size_t kFluteLoopSpan = kFluteLoopEnd - kFluteLoopStart;
constexpr size_t kBlockFrames = 480;
constexpr size_t kLiveBlockFrames = 240;
constexpr size_t kBufferCount = 4;
constexpr double kPi = 3.14159265358979323846;

double TileSample(int key, int elapsed, int remaining) {
  constexpr double freq[] = {261.625, 293.665, 329.63, 349.23, 391.995,
                             440.0, 493.885, 523.25};
  const int safe_key = std::clamp(key, 0, 7);
  const double t = static_cast<double>(elapsed) / kSampleRate;
  const double bend = std::min(t, 0.018);
  const double phase =
      2 * kPi * freq[safe_key] * (t - 0.025 * bend * (1 - bend / 0.036));
  const double wave = std::sin(phase) + 0.21 * std::sin(2 * phase) +
                      0.025 * std::sin(3 * phase);
  const double gain = std::min(1.0, t / 0.004) *
                      (0.25 + 0.12 * std::exp(-std::max(0.0, t - 0.004) / 0.016));
  return wave * gain * std::exp(std::min(0, remaining) / 576.0);
}

// Soft-limit overlapping tiles and ensemble voices above 80% full scale.
int16_t MixedPcm(double mixed) {
  const double peak = std::abs(mixed);
  const double sample =
      peak <= 0.8
          ? mixed
          : std::copysign(0.8 + 0.18 * std::tanh((peak - 0.8) / 0.18), mixed);
  return static_cast<int16_t>(std::lround(sample * 32767.0));
}

// Builds a 100 ms 24 kHz mono PCM WAV buffer matching Web playClick().
std::vector<uint8_t> BuildClickWav(bool accent) {
  constexpr uint32_t kFrames = 2400;  // 100 ms at 24 kHz
  constexpr uint32_t kDataBytes = kFrames * 2;
  constexpr uint32_t kRiffSize = 36 + kDataBytes;
  std::vector<uint8_t> wav(44 + kDataBytes, 0);

  auto write_u32 = [&](size_t off, uint32_t v) {
    wav[off] = static_cast<uint8_t>(v & 0xff);
    wav[off + 1] = static_cast<uint8_t>((v >> 8) & 0xff);
    wav[off + 2] = static_cast<uint8_t>((v >> 16) & 0xff);
    wav[off + 3] = static_cast<uint8_t>((v >> 24) & 0xff);
  };
  auto write_u16 = [&](size_t off, uint16_t v) {
    wav[off] = static_cast<uint8_t>(v & 0xff);
    wav[off + 1] = static_cast<uint8_t>((v >> 8) & 0xff);
  };

  wav[0] = 'R'; wav[1] = 'I'; wav[2] = 'F'; wav[3] = 'F';
  write_u32(4, kRiffSize);
  wav[8] = 'W'; wav[9] = 'A'; wav[10] = 'V'; wav[11] = 'E';
  wav[12] = 'f'; wav[13] = 'm'; wav[14] = 't'; wav[15] = ' ';
  write_u32(16, 16);
  write_u16(20, 1);  // PCM
  write_u16(22, 1);  // mono
  write_u32(24, kSampleRate);
  write_u32(28, kSampleRate * 2);
  write_u16(32, 2);
  write_u16(34, 16);
  wav[36] = 'd'; wav[37] = 'a'; wav[38] = 't'; wav[39] = 'a';
  write_u32(40, kDataBytes);

  const double freq = accent ? 1320.0 : 990.0;
  const double peak = accent ? 0.30 : 0.18;
  auto* samples = reinterpret_cast<int16_t*>(wav.data() + 44);
  for (uint32_t i = 0; i < kFrames; ++i) {
    const double t = static_cast<double>(i) / kSampleRate;
    double env = 0.0;
    if (t < 0.004) {
      env = peak * (t / 0.004);
    } else if (t < 0.085) {
      const double u = (t - 0.004) / 0.081;
      env = peak * std::exp(-6.0 * u);
    }
    const double s = std::sin(2.0 * kPi * freq * t) * env;
    samples[i] = static_cast<int16_t>(std::lround(s * 32767.0));
  }
  return wav;
}

}  // namespace

RecorderAudio::RecorderAudio() {
  wave_event_ = ::CreateEventW(nullptr, FALSE, FALSE, nullptr);
  click_accent_wav_ = BuildClickWav(true);
  click_normal_wav_ = BuildClickWav(false);
}

RecorderAudio::~RecorderAudio() {
  Stop();
  if (wave_event_) {
    ::CloseHandle(wave_event_);
    wave_event_ = nullptr;
  }
}

bool RecorderAudio::LoadPcm(const std::wstring& path,
                            size_t expected_frames_per_note,
                            std::vector<int16_t>* out) {
  std::ifstream file(path, std::ios::binary);
  if (!file.is_open()) {
    return false;
  }
  file.seekg(44, std::ios::beg);
  if (!file.good()) {
    return false;
  }
  const size_t total_samples = 7 * expected_frames_per_note;
  out->resize(total_samples);
  file.read(reinterpret_cast<char*>(out->data()),
            static_cast<std::streamsize>(total_samples * sizeof(int16_t)));
  return file.gcount() ==
         static_cast<std::streamsize>(total_samples * sizeof(int16_t));
}

bool RecorderAudio::LoadAssets(const std::wstring& recorder_wav,
                               const std::wstring& guitar_wav) {
  std::vector<int16_t> flute;
  std::vector<int16_t> chords;
  if (!LoadPcm(recorder_wav, kFluteFrames, &flute) ||
      !LoadPcm(guitar_wav, kGuitarFrames, &chords)) {
    return false;
  }
  flute_ = std::move(flute);
  chords_ = std::move(chords);
  loaded_ = true;
  return true;
}

void RecorderAudio::PlayClick(bool accent) {
  const auto& wav = accent ? click_accent_wav_ : click_normal_wav_;
  if (!wav.empty()) {
    ::PlaySoundW(reinterpret_cast<LPCWSTR>(wav.data()), nullptr,
                 SND_MEMORY | SND_ASYNC | SND_NODEFAULT);
  }
}

void RecorderAudio::Stop() {
  generation_.fetch_add(1);
  playing_.store(false);
  live_mode_.store(false);
  completed_pending_.store(false);
  {
    std::lock_guard<std::mutex> lock(wave_mutex_);
    if (wave_out_) {
      ::waveOutReset(wave_out_);
    }
  }
  if (wave_event_) {
    ::SetEvent(wave_event_);
  }
  if (worker_.joinable()) {
    worker_.join();
  }
  {
    std::lock_guard<std::mutex> lock(live_mu_);
    tile_queue_.clear();
  }
}

double PreviewTrack::Sample(int time, const std::vector<int16_t>& pcm,
                            double target) {
  gain += (target - gain) / 240.0;
  while (index < notes.size() && notes[index].end_ms * 24 <= time) ++index;
  if (index == notes.size() || time < notes[index].start_ms * 24) return 0.0;
  const auto& note = notes[index];
  const auto key = static_cast<size_t>(note.key);
  size_t cursor = static_cast<size_t>(time - note.start_ms * 24);
  if (!guitar && cursor >= kFluteLoopEnd) {
    cursor = kFluteLoopStart + (cursor - kFluteLoopStart) % kFluteLoopSpan;
  }
  const auto sample = pcm[key * (guitar ? kGuitarFrames : kFluteFrames) + cursor];
  const int fade = std::min(guitar ? 360 : 1920, (note.end_ms - note.start_ms) * 6);
  return sample * gain *
         std::min(1.0, static_cast<double>(note.end_ms * 24 - time) / fade);
}

void RecorderAudio::SetVolumes(int first, int second) {
  volumes_[0].store(first / 100.0);
  volumes_[1].store(second / 100.0);
}

bool RecorderAudio::Play(std::vector<PreviewTrack> tracks,
                         int duration_ms,
                         bool loop,
                         int offset_ms,
                         int resume_ms,
                         bool tiles,
                         bool hold_tiles) {
  if ((!loaded_ && !tiles) || duration_ms <= 0 ||
      !wave_event_) {
    return false;
  }
  Stop();

  const uint64_t gen = generation_.fetch_add(1) + 1;
  offset_ms_.store(offset_ms);
  resume_ms_.store(resume_ms);
  for (size_t i = 0; i < tracks.size(); ++i) volumes_[i].store(tracks[i].gain);
  length_frames_.store(duration_ms * 24);
  loop_.store(loop || hold_tiles);
  tiles_released_.store(false);
  completed_pending_.store(false);
  playing_.store(true);

  ::ResetEvent(wave_event_);
  worker_ = std::thread(&RecorderAudio::WorkerLoop, this, gen, std::move(tracks),
                        duration_ms, loop, resume_ms, tiles, hold_tiles);
  return true;
}

void RecorderAudio::StepOnTiles(const std::map<int, int>& pressed) {
  EnqueueTileEvent({pressed, false, 0});
}

void RecorderAudio::TapTiles(const std::vector<int>& keys, int duration_ms) {
  std::map<int, int> mapped;
  for (size_t i = 0; i < keys.size(); ++i) {
    mapped[static_cast<int>(i)] = keys[i];
  }
  EnqueueTileEvent({std::move(mapped), true, std::max(0, duration_ms)});
}

void RecorderAudio::ReleaseTiles() {
  tiles_released_.store(true);
  StepOnTiles({});
}

void RecorderAudio::EnqueueTileEvent(TileEvent event) {
  if (!wave_event_) return;
  {
    std::lock_guard<std::mutex> lock(live_mu_);
    if (live_mode_.load()) {
      tile_queue_.push_back(std::move(event));
      ::SetEvent(wave_event_);
      return;
    }
  }
  if (event.keys.empty()) return;
  Stop();
  {
    std::lock_guard<std::mutex> lock(live_mu_);
    tile_queue_.push_back(std::move(event));
    live_mode_.store(true);
  }
  const uint64_t gen = generation_.fetch_add(1) + 1;
  completed_pending_.store(false);
  playing_.store(false);
  ::ResetEvent(wave_event_);
  worker_ = std::thread(&RecorderAudio::LiveTileLoop, this, gen);
}

void RecorderAudio::LiveTileLoop(uint64_t generation) {
  WAVEFORMATEX format{};
  format.wFormatTag = WAVE_FORMAT_PCM;
  format.nChannels = 1;
  format.nSamplesPerSec = kSampleRate;
  format.wBitsPerSample = 16;
  format.nBlockAlign = 2;
  format.nAvgBytesPerSec = kSampleRate * 2;

  HWAVEOUT out = nullptr;
  if (::waveOutOpen(&out, WAVE_MAPPER, &format,
                    reinterpret_cast<DWORD_PTR>(wave_event_), 0,
                    CALLBACK_EVENT) != MMSYSERR_NOERROR) {
    std::lock_guard<std::mutex> lock(live_mu_);
    tile_queue_.clear();
    live_mode_.store(false);
    return;
  }
  {
    std::lock_guard<std::mutex> lock(wave_mutex_);
    wave_out_ = out;
  }

  struct Voice {
    int key = 0;
    int start = 0;
    int end = INT_MAX;
  };
  std::map<int, Voice> voices;
  int time = 0;

  std::vector<int16_t> buffers[kBufferCount];
  WAVEHDR headers[kBufferCount]{};
  for (size_t b = 0; b < kBufferCount; ++b) {
    buffers[b].resize(kLiveBlockFrames, 0);
    headers[b].lpData = reinterpret_cast<LPSTR>(buffers[b].data());
    headers[b].dwBufferLength =
        static_cast<DWORD>(kLiveBlockFrames * sizeof(int16_t));
    headers[b].dwFlags = WHDR_DONE;
  }

  int silent_blocks = 0;
  bool stopping = false;

  auto fill_block = [&](int16_t* dst, size_t count) -> bool {
    TileEvent change;
    bool has_change = false;
    {
      std::lock_guard<std::mutex> lock(live_mu_);
      if (!tile_queue_.empty()) {
        change = std::move(tile_queue_.front());
        tile_queue_.pop_front();
        has_change = true;
      } else if (voices.empty()) {
        ++silent_blocks;
        if (silent_blocks > 6) {
          live_mode_.store(false);
          return false;
        }
        std::fill(dst, dst + count, static_cast<int16_t>(0));
        return true;
      }
    }
    if (has_change) {
      for (auto& [id, voice] : voices) {
        if (change.keys.find(id) == change.keys.end() && voice.end == INT_MAX) {
          voice.end = std::max(time, voice.start + 1440);
        }
      }
      for (const auto& [id, key] : change.keys) {
        const int safe_key = std::clamp(key, 0, 7);
        auto it = voices.find(id);
        if (change.tap || it == voices.end() || it->second.end != INT_MAX) {
          const int end = change.duration_ms == 0
                              ? INT_MAX
                              : time + change.duration_ms * 24;
          voices[id] = {safe_key, time, end};
        }
      }
    }
    if (voices.empty()) {
      std::fill(dst, dst + count, static_cast<int16_t>(0));
      return true;
    }
    silent_blocks = 0;
    double mix[kLiveBlockFrames]{};
    for (auto it = voices.begin(); it != voices.end();) {
      const Voice& v = it->second;
      if (v.end != INT_MAX && time - v.end >= 2400) {
        it = voices.erase(it);
        continue;
      }
      for (size_t i = 0; i < count; ++i) {
        const int sample_time = time + static_cast<int>(i);
        const int remaining =
            v.end == INT_MAX ? 1 : (v.end - sample_time);
        mix[i] += TileSample(v.key, sample_time - v.start, remaining);
      }
      ++it;
    }
    for (size_t i = 0; i < count; ++i) {
      dst[i] = MixedPcm(mix[i]);
    }
    time += static_cast<int>(count);
    return true;
  };

  while (generation_.load() == generation) {
    bool queued_any = false;
    bool active_buffers = false;
    for (size_t b = 0; b < kBufferCount; ++b) {
      if (generation_.load() != generation) break;
      if (headers[b].dwFlags & WHDR_DONE) {
        if (headers[b].dwFlags & WHDR_PREPARED) {
          ::waveOutUnprepareHeader(out, &headers[b], sizeof(WAVEHDR));
        }
        if (!stopping) {
          if (fill_block(buffers[b].data(), kLiveBlockFrames)) {
            headers[b].dwFlags = 0;
            headers[b].dwBufferLength =
                static_cast<DWORD>(kLiveBlockFrames * sizeof(int16_t));
            if (::waveOutPrepareHeader(out, &headers[b], sizeof(WAVEHDR)) ==
                MMSYSERR_NOERROR) {
              if (::waveOutWrite(out, &headers[b], sizeof(WAVEHDR)) ==
                  MMSYSERR_NOERROR) {
                queued_any = true;
                active_buffers = true;
              }
            }
          } else {
            stopping = true;
          }
        }
      } else {
        active_buffers = true;
      }
    }
    if (stopping && !active_buffers) {
      break;
    }
    if (!queued_any) {
      ::WaitForSingleObject(wave_event_, 15);
    }
  }

  ::waveOutReset(out);
  for (size_t b = 0; b < kBufferCount; ++b) {
    if (headers[b].dwFlags & WHDR_PREPARED) {
      ::waveOutUnprepareHeader(out, &headers[b], sizeof(WAVEHDR));
    }
  }
  {
    std::lock_guard<std::mutex> lock(wave_mutex_);
    wave_out_ = nullptr;
  }
  ::waveOutClose(out);

  if (generation_.load() == generation) {
    std::lock_guard<std::mutex> lock(live_mu_);
    tile_queue_.clear();
    live_mode_.store(false);
  }
}

int RecorderAudio::CurrentPositionMs(bool* just_finished) {
  if (just_finished) {
    *just_finished = false;
  }
  if (completed_pending_.exchange(false)) {
    if (just_finished) {
      *just_finished = true;
    }
    return -1;
  }
  if (!playing_.load()) {
    return -1;
  }
  const int length = length_frames_.load();
  if (length <= 0) {
    return -1;
  }
  MMTIME mm{};
  mm.wType = TIME_SAMPLES;
  {
    std::lock_guard<std::mutex> lock(wave_mutex_);
    if (!wave_out_) {
      return offset_ms_.load() + resume_ms_.load();
    }
    if (::waveOutGetPosition(wave_out_, &mm, sizeof(mm)) != MMSYSERR_NOERROR) {
      return offset_ms_.load() + resume_ms_.load();
    }
  }
  const int resume = resume_ms_.load();
  int64_t frame = 0;
  if (mm.wType == TIME_SAMPLES) {
    frame = static_cast<int64_t>(mm.u.sample);
  } else if (mm.wType == TIME_BYTES) {
    frame = static_cast<int64_t>(mm.u.cb / sizeof(int16_t));
  } else {
    return offset_ms_.load() + resume_ms_.load();
  }
  frame += resume * 24;
  if (!loop_.load() && frame >= length) {
    playing_.store(false);
    completed_pending_.store(false);
    if (just_finished) {
      *just_finished = true;
    }
    return -1;
  }
  return offset_ms_.load() + static_cast<int>((frame % length) / 24);
}

void RecorderAudio::WorkerLoop(uint64_t generation,
                               std::vector<PreviewTrack> tracks,
                               int duration_ms,
                               bool loop,
                               int resume_ms,
                               bool tiles,
                               bool hold_tiles) {
  const auto& notes = tracks.front().notes;
  WAVEFORMATEX format{};
  format.wFormatTag = WAVE_FORMAT_PCM;
  format.nChannels = 1;
  format.nSamplesPerSec = kSampleRate;
  format.wBitsPerSample = 16;
  format.nBlockAlign = 2;
  format.nAvgBytesPerSec = kSampleRate * 2;

  HWAVEOUT out = nullptr;
  if (::waveOutOpen(&out, WAVE_MAPPER, &format,
                    reinterpret_cast<DWORD_PTR>(wave_event_), 0,
                    CALLBACK_EVENT) != MMSYSERR_NOERROR) {
    playing_.store(false);
    completed_pending_.store(true);
    return;
  }
  {
    std::lock_guard<std::mutex> lock(wave_mutex_);
    wave_out_ = out;
  }

  std::vector<int16_t> buffers[kBufferCount];
  WAVEHDR headers[kBufferCount]{};
  for (size_t b = 0; b < kBufferCount; ++b) {
    buffers[b].resize(kBlockFrames, 0);
    headers[b].lpData = reinterpret_cast<LPSTR>(buffers[b].data());
    headers[b].dwBufferLength =
        static_cast<DWORD>(kBlockFrames * sizeof(int16_t));
    headers[b].dwFlags = WHDR_DONE;
  }

  int total_frames = hold_tiles ? INT_MAX : duration_ms * 24;
  int start = resume_ms * 24;
  size_t note_index = 0;
  bool eos = false;

  auto fill_block = [&](int16_t* dst, size_t count) -> size_t {
    if (eos) return 0;
    if (hold_tiles && tiles_released_.load() && total_frames == INT_MAX) {
      total_frames = std::max(duration_ms * 24, start + 2400);
    }
    const size_t size =
        std::min(count, static_cast<size_t>(std::max(0, total_frames - start)));
    for (size_t i = 0; i < size; ++i) {
      const int time = start + static_cast<int>(i);
      if (tiles) {
        while (!hold_tiles && note_index < notes.size() &&
               notes[note_index].end_ms * 24 + 2400 <= time) {
          ++note_index;
        }
        double mixed = 0;
        for (size_t j = note_index; j < notes.size() && notes[j].start_ms * 24 <= time; ++j) {
          const auto& n = notes[j];
          const int end = hold_tiles ? total_frames - 2400 : n.end_ms * 24;
          mixed += TileSample(n.key, time - n.start_ms * 24, end - time);
        }
        dst[i] = MixedPcm(mixed);
        continue;
      }
      double mixed = 0.0;
      for (size_t p = 0; p < tracks.size(); ++p) {
        auto& part = tracks[p];
        mixed += part.Sample(time, part.guitar ? chords_ : flute_,
                             volumes_[p].load(std::memory_order_relaxed));
      }
      dst[i] = tracks.size() == 1 ? static_cast<int16_t>(std::lround(mixed))
                                  : MixedPcm(mixed / 32767.0);
    }
    start += static_cast<int>(size);
    if (start >= total_frames) {
      if (loop) {
        start = 0;
        note_index = 0;
        for (auto& part : tracks) part.index = 0;
      } else {
        eos = true;
      }
    }
    return size;
  };

  while (generation_.load() == generation) {
    bool queued_any = false;
    bool active_buffers = false;
    for (size_t b = 0; b < kBufferCount; ++b) {
      if (generation_.load() != generation) break;
      if (headers[b].dwFlags & WHDR_DONE) {
        if (headers[b].dwFlags & WHDR_PREPARED) {
          ::waveOutUnprepareHeader(out, &headers[b], sizeof(WAVEHDR));
        }
        if (!eos) {
          const size_t filled = fill_block(buffers[b].data(), kBlockFrames);
          if (filled > 0) {
            headers[b].dwFlags = 0;
            headers[b].dwBufferLength =
                static_cast<DWORD>(filled * sizeof(int16_t));
            if (::waveOutPrepareHeader(out, &headers[b], sizeof(WAVEHDR)) ==
                MMSYSERR_NOERROR) {
              if (::waveOutWrite(out, &headers[b], sizeof(WAVEHDR)) ==
                  MMSYSERR_NOERROR) {
                queued_any = true;
                active_buffers = true;
              }
            }
          }
        }
      } else {
        active_buffers = true;
      }
    }
    if (eos && !active_buffers) {
      break;
    }
    if (!queued_any) {
      ::WaitForSingleObject(wave_event_, 20);
    }
  }

  ::waveOutReset(out);
  for (size_t b = 0; b < kBufferCount; ++b) {
    if (headers[b].dwFlags & WHDR_PREPARED) {
      ::waveOutUnprepareHeader(out, &headers[b], sizeof(WAVEHDR));
    }
  }
  {
    std::lock_guard<std::mutex> lock(wave_mutex_);
    wave_out_ = nullptr;
  }
  ::waveOutClose(out);

  if (generation_.load() == generation) {
    playing_.store(false);
    completed_pending_.store(true);
  }
}
