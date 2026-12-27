import { sanitizeDiagnostic, type DiagnosticFields } from '../remote-chat/diagnosticSchema';
import type { ConnectionDiagnostic } from '../remote-chat/diagnostics';
import type { DesktopStats } from './protocol';

const SAMPLE_INTERVAL_MS = 2000;
const MAX_PAIR_AGE_MS = 3000;
const protocols = { UDP: 'udp', TCP: 'tcp', TLS: 'tls' } as const;

function emit(report: ConnectionDiagnostic, fields: DiagnosticFields) {
  // No identifiers from the peer or RTC report. The authenticated link supplies
  // session identity and gates uploads on server support and buffer pressure.
  try { report('desktop-video', sanitizeDiagnostic({ scope: 'desktop', ...fields })); }
  catch { /* A diagnostic consumer must not interrupt the stream or lease renewal. */ }
}

/** A status poll and a control-channel snapshot carry the same monotonic sample number. */
export function reportVideoSender(report: ConnectionDiagnostic, stats: Partial<DesktopStats>, previous?: number) {
  const sender = stats.videoSender;
  const sample = sender?.sample;
  if (!sender || sample === undefined || !Number.isSafeInteger(sample) || sample < 0 || sample === previous) {
    return previous;
  }
  emit(report, {
    videoSide: 'sender', mode: stats.connection, videoSample: sample, durationMs: sender.durationMs,
    videoWidth: stats.width, videoHeight: stats.height, sentFps: stats.fps, targetBps: stats.bitrate,
    minTargetBps: sender.minTargetBps ?? undefined, sentBps: sender.sentBps, capacityBps: sender.capacityBps ?? undefined,
    videoPackets: sender.packets, repairRequests: sender.repairRequests, repairs: sender.repairs,
    peakWriteMs: sender.peakWriteMs, peakFrameMs: sender.peakFrameMs, rttMs: sender.rttMs ?? undefined,
    lossBasisPoints: sender.lossBasisPoints ?? undefined, ackLagMs: sender.ackLagMs ?? undefined,
    pendingBytes: sender.pendingBytes ?? undefined,
  });
  return sample;
}

/** Use the existing receiver sampler. Never pair a new path or stalled sender with old counters. */
export class VideoReceiverDiagnostics {
  private recent?: { sample: number; at: number };
  private last?: number;
  private sentAt = -Infinity;

  note(stats: DesktopStats) {
    const sample = stats.videoSender?.sample;
    if (sample !== undefined && Number.isSafeInteger(sample) && sample >= 0 && sample !== this.last
      && this.recent?.sample !== sample) this.recent = { sample, at: Date.now() };
  }

  report(report: ConnectionDiagnostic, stats: Partial<DesktopStats>) {
    const now = Date.now();
    if (now - this.sentAt < SAMPLE_INTERVAL_MS || (stats.receivedBitrate === undefined
      && stats.receivedFps === undefined && stats.lossPercent === undefined)) return;
    this.sentAt = now;
    const sample = this.recent && now - this.recent.at <= MAX_PAIR_AGE_MS ? this.recent.sample : undefined;
    if (this.recent) this.last = this.recent.sample;
    this.recent = undefined;
    emit(report, {
      videoSide: 'receiver', mode: stats.connection, videoSample: sample, transport: stats.nativeMedia ? 'mesh' : 'rtc',
      videoProtocol: stats.transport && protocols[stats.transport], rttMs: stats.rttMs, decodeMs: stats.decodeMs,
      videoWidth: stats.width, videoHeight: stats.height, receivedBps: stats.receivedBitrate, receivedFps: stats.receivedFps,
      lossBasisPoints: stats.lossPercent === undefined ? undefined : stats.lossPercent * 100,
    });
  }
}
