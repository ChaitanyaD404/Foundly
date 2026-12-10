import { GuestButton } from '../components/GuestButton';
import { handleTabKeys } from '../components/keyboardTabs';
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Lock,
  MapPin,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import type { ItemType, PrivateReport } from '../types/foundly';

const CATEGORIES = [
  'Electronics & Optics',
  'Audio & Wearables',
  'Luggage & Bags',
  'Wallets & Keys',
  'Documents & IDs',
  'Eyewear & Watches',
  'Other Personal Items',
];

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface SelectedPhoto {
  dataUrl: string;
  mimeType: string;
  name: string;
  sizeBytes: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

export const ReportPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, authLoading, createPrivateReport } = useAuth();

  const reportType: ItemType = searchParams.get('type') === 'found' ? 'found' : 'lost';
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [brandModel, setBrandModel] = useState('');
  const [color, setColor] = useState('');
  const [distinguishingMarks, setDistinguishingMarks] = useState('');
  const [location, setLocation] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [claimQuestion, setClaimQuestion] = useState('');
  const [claimAnswer, setClaimAnswer] = useState('');
  const [contactPreference, setContactPreference] = useState(
    'In-app relay (privacy-first)'
  );

  const [photo, setPhoto] = useState<SelectedPhoto | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [submittedReport, setSubmittedReport] = useState<PrivateReport | null>(null);
  const [matchesCreated, setMatchesCreated] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  const handleTypeSwitch = (next: ItemType) => {
    setSearchParams({ type: next });
    setSubmittedReport(null);
  };

  const handleImageFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setPhotoError(null);

    const normalizedType =
      file.type.toLowerCase() === 'image/jpg'
        ? 'image/jpeg'
        : file.type.toLowerCase();

    if (!ALLOWED_MIME_TYPES.has(normalizedType)) {
      setPhotoError('Unsupported format. Please choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      setPhotoError('Image must be non-empty and under 5 MB.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPhoto({
        dataUrl,
        mimeType: normalizedType,
        name: file.name,
        sizeBytes: file.size,
      });
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Unable to process selected image.'
      );
    }
  };

  const startLiveCamera = async () => {
    setCameraError(null);
    setPhotoError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        'Live camera preview is not supported in this browser. Use the mobile camera picker or file upload instead.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        'Camera access was denied or unavailable. Use "Take Photo" or upload a JPG, PNG, or WebP file.'
      );
      stopCameraStream();
    }
  };

  const captureFromLiveCamera = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera frame is not ready yet. Please try again.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('Unable to capture frame.');
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const approxBytes = Math.round((dataUrl.length * 3) / 4);
    if (approxBytes > MAX_FILE_BYTES) {
      setPhotoError('Captured frame exceeded 5 MB. Please upload a smaller photo.');
      stopCameraStream();
      return;
    }

    setPhoto({
      dataUrl,
      mimeType: 'image/jpeg',
      name: `camera-capture-${Date.now()}.jpg`,
      sizeBytes: approxBytes,
    });
    stopCameraStream();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !location.trim()) return;
    setSubmitError(null);
    setSubmitting(true);

    try {
      const result = await createPrivateReport({
        type: reportType,
        title: title.trim(),
        category,
        brandModel: brandModel.trim() || 'Unspecified',
        color: color.trim() || 'Unspecified',
        distinguishingMarks:
          distinguishingMarks.trim() || 'No additional marks provided.',
        location: location.trim(),
        dateTime: dateTime ? new Date(dateTime).toISOString() : '',
        claimQuestion: reportType === 'found' ? claimQuestion : undefined,
        claimAnswer: reportType === 'found' ? claimAnswer : undefined,
        contactPreference,
        imageDataUrl: photo?.dataUrl,
        imageMime: photo?.mimeType,
      });

      setSubmittedReport(result.report);
      setMatchesCreated(result.matchesCreated);
      setTitle('');
      setBrandModel('');
      setColor('');
      setDistinguishingMarks('');
      setLocation('');
      setPhoto(null);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save report.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto rounded-2xl border border-border bg-surface p-10 text-center text-sm text-muted">
        Checking member session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-border bg-surface p-8 text-center space-y-4">
        <div className="mx-auto h-11 w-11 rounded-xl bg-forest-soft text-forest flex items-center justify-center">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="font-display text-xl font-semibold text-ink">
          Open a workspace to submit your report
        </h2>
        <p className="text-sm text-muted leading-relaxed">
          Continue as a guest to upload photos, save a report, and receive match alerts. Your guest workspace stays in this browser.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <GuestButton />
          <Link
            to={`/auth?mode=login&next=${encodeURIComponent(`/report?type=${reportType}`)}`}
            className="rounded-xl bg-forest px-5 py-2.5 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
          >
            Sign in
          </Link>
          <Link
            to={`/auth?mode=register&next=${encodeURIComponent(`/report?type=${reportType}`)}`}
            className="rounded-xl border border-border-strong bg-surface px-5 py-2.5 text-xs font-medium text-ink hover:bg-ivory transition-colors"
          >
            Create account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
              Submit Item Report
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-forest/25 bg-forest-soft px-2.5 py-0.5 text-[11px] font-medium text-forest">
              {user.authProvider === 'guest' ? 'Guest workspace' : user.email}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Reports are persisted to your account and automatically scored
            against opposite-type reports from other members.
          </p>
        </div>

        {/* Segmented Switch */}
        <div
          role="tablist" onKeyDown={handleTabKeys}
          aria-label="Report type"
          className="inline-flex rounded-xl border border-border bg-surface p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={reportType === 'lost'} tabIndex={reportType === 'lost' ? 0 : -1}
            onClick={() => handleTypeSwitch('lost')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
              reportType === 'lost'
                ? 'bg-forest text-ivory'
                : 'text-muted hover:text-ink'
            }`}
          >
            Lost Item
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={reportType === 'found'} tabIndex={reportType === 'found' ? 0 : -1}
            onClick={() => handleTypeSwitch('found')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
              reportType === 'found'
                ? 'bg-forest text-ivory'
                : 'text-muted hover:text-ink'
            }`}
          >
            Found Item
          </button>
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900 flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-700" />
          <span>{submitError}</span>
        </div>
      )}

      {submittedReport && (
        <div
          role="status"
          className="rounded-2xl border border-forest/25 bg-forest-soft p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-forest shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-ink">
                {submittedReport.type === 'lost' ? 'Lost' : 'Found'} report saved:{' '}
                {submittedReport.title}
              </p>
              <p className="text-xs text-muted mt-0.5">
                {matchesCreated > 0
                  ? `${matchesCreated} potential match${matchesCreated === 1 ? '' : 'es'} detected in Match Center.`
                  : 'Saved privately to My Reports. Foundly will match it as new opposite-type reports arrive.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/my-reports"
              className="rounded-lg bg-forest px-3.5 py-2 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
            >
              My Reports
            </Link>
            <Link
              to="/matches"
              className="rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-ivory transition-colors"
            >
              Match Center
            </Link>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-border bg-surface p-6 sm:p-8 space-y-7"
      >
        {/* Real Image Upload & Camera Capture */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label className="text-sm font-semibold text-ink">
              Item Photo (JPG, PNG, WebP · max 5 MB)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-ivory px-3 py-1.5 text-xs font-medium text-ink hover:bg-forest-soft cursor-pointer transition-colors">
                <Camera className="h-3.5 w-3.5 text-forest" />
                Take Photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={(e) => void handleImageFile(e.target.files)}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={cameraOpen ? stopCameraStream : () => void startLiveCamera()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-forest hover:bg-ivory transition-colors"
              >
                <Camera className="h-3.5 w-3.5" />
                {cameraOpen ? 'Close Camera' : 'Live Camera'}
              </button>
            </div>
          </div>

          {photoError && (
            <div
              role="alert"
              className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
              <span>{photoError}</span>
            </div>
          )}

          {cameraError && (
            <div
              role="alert"
              className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
              <span>{cameraError}</span>
            </div>
          )}

          {cameraOpen && (
            <div className="mb-4 rounded-xl border border-border bg-ink overflow-hidden">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full max-h-72 object-cover"
              />
              <div className="p-3 bg-surface border-t border-border flex items-center justify-between gap-2">
                <span className="text-xs text-muted">
                  Position item in frame and capture
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="inline-flex items-center gap-1 rounded-lg border border-border-strong px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={captureFromLiveCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-3.5 py-1.5 text-xs font-medium text-ivory hover:bg-forest-hover"
                  >
                    <Camera className="h-3.5 w-3.5 text-lime" />
                    Capture Frame
                  </button>
                </div>
              </div>
            </div>
          )}

          {!photo ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleImageFile(e.dataTransfer.files);
              }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-forest bg-forest-soft/50'
                  : 'border-border-strong bg-ivory/50 hover:bg-ivory'
              }`}
            >
              <UploadCloud className="h-6 w-6 text-forest mb-2" />
              <span className="text-sm font-medium text-ink">
                Click to upload or drag &amp; drop
              </span>
              <span className="text-xs text-muted mt-1">
                Stored securely with random keys; only authorized participants can
                view
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleImageFile(e.target.files)}
                className="sr-only"
              />
            </label>
          ) : (
            <div className="rounded-xl border border-border bg-ivory/40 p-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={photo.dataUrl}
                  alt={photo.name}
                  className="h-20 w-20 rounded-lg object-cover border border-border shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink truncate">
                    {photo.name}
                  </p>
                  <p className="text-[11px] text-muted mt-0.5">
                    {photo.mimeType} · {(photo.sizeBytes / 1024).toFixed(0)} KB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPhoto(null)}
                aria-label="Remove selected photo"
                className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          )}
        </div>

        {/* Item Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-border">
          <div className="sm:col-span-2">
            <label
              htmlFor="item-title"
              className="block text-xs font-semibold text-ink mb-1.5"
            >
              Item Title *
            </label>
            <input
              id="item-title"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                reportType === 'lost'
                  ? 'e.g., Sony Alpha A7C II with 35mm lens'
                  : 'e.g., Black Mirrorless Camera in Canvas Case'
              }
              className="w-full rounded-xl border border-border-strong bg-ivory/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:bg-surface focus:border-forest outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="item-category"
              className="block text-xs font-semibold text-ink mb-1.5"
            >
              Category
            </label>
            <select
              id="item-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-ivory/40 px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-forest outline-none transition-colors"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="item-brand"
              className="block text-xs font-semibold text-ink mb-1.5"
            >
              Brand / Model
            </label>
            <input
              id="item-brand"
              type="text"
              maxLength={80}
              value={brandModel}
              onChange={(e) => setBrandModel(e.target.value)}
              placeholder="e.g., Apple, Rimowa, Bellroy"
              className="w-full rounded-xl border border-border-strong bg-ivory/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:bg-surface focus:border-forest outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="item-color"
              className="block text-xs font-semibold text-ink mb-1.5"
            >
              Primary Color &amp; Material
            </label>
            <input
              id="item-color"
              type="text"
              maxLength={60}
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="e.g., Matte black anodized aluminum"
              className="w-full rounded-xl border border-border-strong bg-ivory/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:bg-surface focus:border-forest outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="item-datetime"
              className="block text-xs font-semibold text-ink mb-1.5"
            >
              {reportType === 'lost'
                ? 'Last Seen Date & Time'
                : 'Found Date & Time'}
            </label>
            <input
              id="item-datetime"
              type="datetime-local"
              required
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-ivory/40 px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-forest outline-none transition-colors"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="item-location"
              className="block text-xs font-semibold text-ink mb-1.5"
            >
              {reportType === 'lost'
                ? 'Last Known Location *'
                : 'Location Found *'}
            </label>
            <div className="relative">
              <MapPin className="h-4 w-4 text-forest absolute left-3.5 top-3" />
              <input
                id="item-location"
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Ferry Building Pier 1, San Francisco"
                className="w-full rounded-xl border border-border-strong bg-ivory/40 pl-10 pr-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:bg-surface focus:border-forest outline-none transition-colors"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="item-marks"
              className="block text-xs font-semibold text-ink mb-1.5"
            >
              Distinguishing Marks &amp; Verification Cues
            </label>
            <textarea
              id="item-marks"
              rows={3}
              maxLength={1000}
              value={distinguishingMarks}
              onChange={(e) => setDistinguishingMarks(e.target.value)}
              placeholder="Scratches, engravings, stickers, strap type, or contents used to verify ownership."
              className="w-full rounded-xl border border-border-strong bg-ivory/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:bg-surface focus:border-forest outline-none transition-colors resize-none"
            />
          </div>

          {reportType === 'found' && (
            <fieldset className="sm:col-span-2 space-y-3 rounded-xl border border-border p-4">
              <legend className="px-1 text-sm font-semibold text-ink">Ownership check</legend>
              <p className="text-xs text-muted">Ask about a detail only the owner would know. Keep the answer out of the title, description, and photo.</p>
              <label className="block text-xs font-semibold">
                Question for the owner
                <input className="mt-1 block w-full rounded-lg border border-border p-2" value={claimQuestion}
                  onChange={event => setClaimQuestion(event.target.value)} required minLength={8} maxLength={160}
                  placeholder="What are the last four digits of the serial number?" />
              </label>
              <label className="block text-xs font-semibold">
                Private answer
                <input className="mt-1 block w-full rounded-lg border border-border p-2" type="password" value={claimAnswer}
                  onChange={event => setClaimAnswer(event.target.value)} required minLength={3} maxLength={160} autoComplete="off" />
              </label>
            </fieldset>
          )}

          <div className="sm:col-span-2">
            <label
              htmlFor="contact-pref"
              className="block text-xs font-semibold text-ink mb-1.5"
            >
              Contact Relay Preference
            </label>
            <select
              id="contact-pref"
              value={contactPreference}
              onChange={(e) => setContactPreference(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-ivory/40 px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-forest outline-none transition-colors"
            >
              <option>In-app relay (privacy-first)</option>
              <option>Custodian desk drop-off</option>
              <option>SMS + In-app relay</option>
              <option>Email relay</option>
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-muted">
            Personal contact details remain hidden until ownership is verified.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-forest px-6 py-3 text-sm font-medium text-ivory hover:bg-forest-hover disabled:opacity-60 transition-colors"
          >
            {submitting
              ? 'Saving...'
              : reportType === 'lost'
                ? 'Publish Lost Report'
                : 'Publish Found Report'}
          </button>
        </div>
      </form>
    </div>
  );
};
