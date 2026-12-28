import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Camera,
  Check,
  MessageSquare,
  Mic,
  Paperclip,
  Send,
  Smile,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CartItem, Product, StoreSettings, UserProfile } from '../types';
import { WhatsAppIcon } from './WhatsAppIcon';
import { tryInstantLocalAnswer } from '../lib/salesmanFastPath';

export interface SalesmanAction {
  type:
    | 'filter_category'
    | 'search_products'
    | 'open_product'
    | 'open_media'
    | 'add_to_cart'
    | 'remove_from_cart'
    | 'update_cart_qty'
    | 'open_cart'
    | 'open_account'
    | 'scroll_to_section'
    | 'confirm_order'
    | 'compare_products'
    | 'apply_bargain';
  productId?: string;
  productIds?: string[];
  negotiatedPrice?: number;
  category?: string;
  query?: string;
  mediaTab?: 'photos' | 'video';
  quantity?: number;
  sectionId?: 'catalog' | 'media-hub';
  customerName?: string;
  customerPhone?: string;
  shippingAddress?: string;
  paymentMethod?: 'cod' | 'cash_counter' | 'mobile_banking';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  executedLabels?: string[];
  isVoice?: boolean;
  imagePreview?: string;
}

interface SalesmanWidgetProps {
  products: Product[];
  cart: CartItem[];
  settings: StoreSettings;
  userProfile: UserProfile | null;
  recentOrderNumbers: string[];
  onExecuteActions: (actions: SalesmanAction[]) => Promise<string[]>;
}

function toBengaliDigits(num: number): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(num).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('অডিও প্রক্রিয়াকরণে সমস্যা হয়েছে।'));
    reader.readAsDataURL(blob);
  });
}

async function readJsonSafe<T>(res: Response): Promise<T> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error('সার্ভারের সাথে সংযোগে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
  }
}

export function SalesmanWidget({
  products,
  cart,
  settings,
  userProfile,
  recentOrderNumbers,
  onExecuteActions,
}: SalesmanWidgetProps) {
  const [open, setOpen] = useState(false);
  const [showQuickChips, setShowQuickChips] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [queueSerial, setQueueSerial] = useState<number | null>(null);
  const [requestingMic, setRequestingMic] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [micDeniedInIframe, setMicDeniedInIframe] = useState(false);
  const [attachedImageBase64, setAttachedImageBase64] = useState('');
  const [attachedImageMime, setAttachedImageMime] = useState('image/jpeg');
  const [attachedImagePreview, setAttachedImagePreview] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: `আসসালামু আলাইকুম! ${settings.storeName}-এ আপনাকে স্বাগতম। লিখে, ছবি পাঠিয়ে বা মাইক চেপে ধরে কথা বলে পণ্য খুঁজুন ও অর্ডার করুন!`,
    },
  ]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const discardRecordingRef = useRef(false);
  const isHoldGestureRef = useRef(false);
  const stopOnPointerUpRef = useRef(false);
  const lastPointerDownMsRef = useRef(0);
  const pendingPermissionPointerRef = useRef(false);
  const permissionTriggeredAtMsRef = useRef(0);
  const pressStartMsRef = useRef(0);
  const recordStartMsRef = useRef(0);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const attachInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, recording, queueSerial]);

  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => {
        if (prev >= 59) {
          mediaRecorderRef.current?.stop();
          return prev;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  const stopPlayback = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    setSpeakingMsgId(null);
  };

  const playMicReadyChime = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.24);
      osc.onended = () => {
        void ctx.close().catch(() => undefined);
      };
    } catch {
      // Ignore WebAudio restriction errors
    }
  };

  useEffect(() => {
    return () => {
      stopPlayback();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const speakText = async (msgId: string, text: string) => {
    const cleanText = text.trim();
    if (!cleanText) return;
    stopPlayback();
    setSpeakingMsgId(msgId);

    try {
      let dataUrl = ttsCacheRef.current.get(cleanText);
      if (!dataUrl) {
        const res = await fetch('/api/salesman/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanText }),
        });
        if (!res.ok) {
          setSpeakingMsgId(null);
          return;
        }
        const data = await readJsonSafe<{ audioBase64?: string; mimeType?: string }>(res);
        if (!data.audioBase64) {
          setSpeakingMsgId(null);
          return;
        }
        dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        ttsCacheRef.current.set(cleanText, dataUrl);
      }

      const audio = new Audio(dataUrl);
      activeAudioRef.current = audio;
      audio.onended = () => {
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
          setSpeakingMsgId(null);
        }
      };
      audio.onerror = () => {
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
          setSpeakingMsgId(null);
        }
      };
      await audio.play();
    } catch {
      setSpeakingMsgId(null);
    }
  };

  const buildStorePayload = (historyMsgs: ChatMessage[]) => ({
    history: historyMsgs.slice(-4).map((m) => ({
      role: m.role,
      text: m.text,
    })),
    catalog: products
      .filter((p) => p.isActive)
      .slice(0, 80)
      .map((p) => ({
        id: p.id,
        title: p.title,
        brand: p.brand,
        category: p.category,
        price: p.price,
        compareAtPrice: p.compareAtPrice,
        minBargainPrice: p.minBargainPrice,
        stock: p.stock,
        status: p.status,
        hasPhotoLink: Boolean(p.photoLink),
        hasVideoLink: Boolean(p.videoLink),
      })),
    cart: cart.map((c) => ({
      productId: c.product.id,
      title: c.product.title,
      price: c.product.price,
      quantity: c.quantity,
    })),
    storeInfo: {
      storeName: settings.storeName,
      currencySymbol: settings.currencySymbol,
      deliveryFee: settings.deliveryFee,
      freeDeliveryThreshold: settings.freeDeliveryThreshold,
    },
    customerContext: {
      isSignedIn: Boolean(userProfile),
      displayName: userProfile?.displayName || 'অতিথি',
      phone: userProfile?.phone || '',
      address: userProfile?.address || '',
      recentOrderNumbers,
    },
  });

  const pollSalesmanQueue = async (
    jobId: string,
    initialSerial: number
  ): Promise<{ transcript?: string; reply?: string; actions?: SalesmanAction[] }> => {
    setQueueSerial(initialSerial);
    for (let attempt = 0; attempt < 120; attempt++) {
      await new Promise((r) => setTimeout(r, 450));
      const res = await fetch(`/api/salesman/queue/${encodeURIComponent(jobId)}`);
      const qData = await readJsonSafe<{
        status: 'queued' | 'processing' | 'done' | 'error';
        serialNumber?: number;
        result?: { transcript?: string; reply?: string; actions?: SalesmanAction[] };
        error?: string;
      }>(res);

      if (!res.ok) {
        throw new Error(qData.error || 'কিউ স্ট্যাটাস পাওয়া যায়নি।');
      }

      if (qData.status === 'queued') {
        setQueueSerial(qData.serialNumber ?? 1);
      } else if (qData.status === 'processing') {
        setQueueSerial(0);
      } else if (qData.status === 'done' && qData.result) {
        setQueueSerial(null);
        return qData.result;
      } else if (qData.status === 'error') {
        setQueueSerial(null);
        throw new Error(qData.error || 'উত্তর তৈরি করা যায়নি।');
      }
    }
    setQueueSerial(null);
    throw new Error('অপেক্ষার সময়সীমা শেষ হয়েছে, অনুগ্রহ করে আবার চেষ্টা করুন।');
  };

  const dispatchToSalesmanApi = async (payload: Record<string, unknown>) => {
    const response = await fetch('/api/salesman', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await readJsonSafe<{
      queued?: boolean;
      jobId?: string;
      serialNumber?: number;
      transcript?: string;
      reply?: string;
      actions?: SalesmanAction[];
      error?: string;
    }>(response);

    if (response.status === 202 && data.queued && data.jobId) {
      return pollSalesmanQueue(data.jobId, data.serialNumber || 1);
    }

    if (!response.ok) {
      throw new Error(data.error || 'সেলসম্যানের সাথে সংযোগ করা যাচ্ছে না।');
    }

    return data;
  };

  const handleImageFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('ছবির আকার ৫ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const match = result.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,(.+)$/i);
      if (match) {
        const normalizedMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        setAttachedImageMime(normalizedMime);
        setAttachedImageBase64(match[2]);
        setAttachedImagePreview(result);
        setErrorMsg('');
      } else {
        setErrorMsg('অনুগ্রহ করে JPG, PNG, WEBP বা GIF ছবি নির্বাচন করুন।');
      }
    };
    reader.readAsDataURL(file);
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    const hasImg = Boolean(attachedImageBase64 && !textOverride);
    if ((!text && !hasImg) || sending || recording) return;

    stopPlayback();
    setErrorMsg('');
    setInfoMsg('');
    setShowQuickChips(false);

    const imgBase64ToSend = hasImg ? attachedImageBase64 : '';
    const imgMimeToSend = hasImg ? attachedImageMime : '';
    const imgPreviewToKeep = hasImg ? attachedImagePreview : '';

    if (!textOverride) {
      setInput('');
      setAttachedImageBase64('');
      setAttachedImagePreview('');
    }

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: text || 'এই ছবিটির মতো পণ্য আছে কি?',
      imagePreview: imgPreviewToKeep || undefined,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setSending(true);

    // Instant local fast-path for common questions (sub-second, zero AI wait)
    if (!hasImg && text) {
      const instant = tryInstantLocalAnswer(
        text,
        products,
        settings,
        cart.reduce((s, c) => s + c.quantity, 0),
        Boolean(userProfile)
      );
      if (instant) {
        try {
          const actions: SalesmanAction[] = instant.actions;
          const executedLabels = actions.length > 0 ? await onExecuteActions(actions) : [];
          const replyId = `m_${Date.now()}`;
          setMessages((prev) => [
            ...prev,
            {
              id: replyId,
              role: 'model',
              text: instant.reply,
              executedLabels,
            },
          ]);
          if (voiceReplyEnabled) {
            void speakText(replyId, instant.reply);
          }
        } finally {
          setQueueSerial(null);
          setSending(false);
        }
        return;
      }
    }

    try {
      const data = await dispatchToSalesmanApi({
        message: text,
        imageBase64: imgBase64ToSend || undefined,
        imageMimeType: imgMimeToSend || undefined,
        ...buildStorePayload(nextMessages),
      });

      const actions = Array.isArray(data.actions) ? data.actions : [];
      const executedLabels = actions.length > 0 ? await onExecuteActions(actions) : [];
      const replyText = data.reply || 'সম্পন্ন হয়েছে! আর কীভাবে সাহায্য করতে পারি?';
      const replyId = `m_${Date.now()}`;

      setMessages((prev) => [
        ...prev,
        {
          id: replyId,
          role: 'model',
          text: replyText,
          executedLabels,
        },
      ]);

      if (voiceReplyEnabled) {
        void speakText(replyId, replyText);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'কিছু একটা সমস্যা হয়েছে।');
    } finally {
      setQueueSerial(null);
      setSending(false);
    }
  };

  const sendVoiceBlob = async (blob: Blob, mimeType: string) => {
    if (blob.size < 450) {
      setInfoMsg('কথা বলতে মাইক বাটনটি চেপে ধরে বলুন, বলা শেষে ছেড়ে দিন।');
      return;
    }

    stopPlayback();
    setErrorMsg('');
    setInfoMsg('');
    const placeholderId = `uv_${Date.now()}`;
    const placeholderMsg: ChatMessage = {
      id: placeholderId,
      role: 'user',
      text: 'ভয়েস বার্তা পাঠানো হচ্ছে...',
      isVoice: true,
    };
    const historyBefore = [...messages];
    setMessages((prev) => [...prev, placeholderMsg]);
    setSending(true);

    try {
      const audioBase64 = await blobToBase64(blob);
      const data = await dispatchToSalesmanApi({
        audioBase64,
        audioMimeType: mimeType,
        ...buildStorePayload(historyBefore),
      });

      const spokenText = data.transcript?.trim() || 'ভয়েস বার্তা';
      const actions = Array.isArray(data.actions) ? data.actions : [];
      const executedLabels = actions.length > 0 ? await onExecuteActions(actions) : [];
      const replyText = data.reply || 'সম্পন্ন হয়েছে! আর কীভাবে সাহায্য করতে পারি?';
      const replyId = `m_${Date.now()}`;

      setMessages((prev) => [
        ...prev.map((m) => (m.id === placeholderId ? { ...m, text: spokenText } : m)),
        {
          id: replyId,
          role: 'model',
          text: replyText,
          executedLabels,
        },
      ]);

      if (voiceReplyEnabled) {
        void speakText(replyId, replyText);
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== placeholderId));
      setErrorMsg(err instanceof Error ? err.message : 'ভয়েস বার্তা পাঠানো যায়নি।');
    } finally {
      setQueueSerial(null);
      setSending(false);
    }
  };

  const stopAndSendRecording = () => {
    isHoldGestureRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardRecordingRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const beginRecordingSession = async () => {
    if (sending || recording || requestingMic) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('আপনার ব্রাউজারে মাইক্রোফোন ভয়েস রেকর্ডিং সমর্থিত নয়।');
      return;
    }

    stopPlayback();
    setErrorMsg('');
    setInfoMsg('');
    setMicDeniedInIframe(false);
    setRequestingMic(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setRequestingMic(false);
      mediaStreamRef.current = stream;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/aac',
      ];
      const chosenMime =
        preferredTypes.find(
          (type) =>
            typeof MediaRecorder.isTypeSupported === 'function' &&
            MediaRecorder.isTypeSupported(type)
        ) || '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      discardRecordingRef.current = false;
      recordStartMsRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const chunks = audioChunksRef.current;
        let mime = (recorder.mimeType || chosenMime || 'audio/webm')
          .split(';')[0]
          .trim()
          .toLowerCase();
        if (mime.startsWith('video/')) {
          mime = mime.replace('video/', 'audio/');
        }
        if (!mime) mime = 'audio/webm';

        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setRecording(false);
        isHoldGestureRef.current = false;
        stopOnPointerUpRef.current = false;

        if (discardRecordingRef.current) {
          discardRecordingRef.current = false;
          return;
        }

        const blob = new Blob(chunks, { type: mime });
        if (blob.size < 250) {
          setInfoMsg('ভয়েস শোনা যায়নি। মাইক বাটন চেপে ধরে কথা বলুন অথবা ট্যাপ করে কথা বলে পাঠান।');
          return;
        }

        void sendVoiceBlob(blob, mime);
      };

      try {
        recorder.start(250);
      } catch {
        recorder.start();
      }
      setRecording(true);
    } catch (err) {
      setRequestingMic(false);
      isHoldGestureRef.current = false;
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMsg('ডিভাইসে কোনো মাইক্রোফোন খুঁজে পাওয়া যায়নি।');
      } else {
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setMicPermissionState('denied');
        }
        if (inIframe) {
          setMicDeniedInIframe(true);
          setErrorMsg(
            'প্রিভিউ ফ্রেমে ব্রাউজার মাইক্রোফোন ব্লক করেছে। নিচের "নতুন ট্যাবে খুলুন" বাটনে চাপ দিলে মাইক ১০০% কাজ করবে।'
          );
        } else {
          setErrorMsg(
            'মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজারের অ্যাড্রেস বারের পাশের আইকন থেকে মাইক্রোফোন Allow দিন।'
          );
        }
      }
    }
  };

  const requestMicPermission = async () => {
    if (sending || recording || requestingMic) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('আপনার ব্রাউজারে মাইক্রোফোন ভয়েস রেকর্ডিং সমর্থিত নয়।');
      return;
    }

    stopPlayback();
    setErrorMsg('');
    setInfoMsg('');
    setMicDeniedInIframe(false);
    setRequestingMic(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setRequestingMic(false);
      setMicPermissionState('granted');
      playMicReadyChime();
      setInfoMsg('মাইক্রোফোন অনুমতি চালু হয়েছে! এখন মাইক চেপে ধরে কথা বলুন, ছেড়ে দিলে এআই-তে চলে যাবে।');
    } catch (err) {
      setRequestingMic(false);
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMsg('ডিভাইসে কোনো মাইক্রোফোন খুঁজে পাওয়া যায়নি।');
      } else {
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setMicPermissionState('denied');
        }
        if (inIframe) {
          setMicDeniedInIframe(true);
          setErrorMsg(
            'প্রিভিউ ফ্রেমে ব্রাউজার মাইক্রোফোন ব্লক করেছে। নিচের "নতুন ট্যাবে খুলুন" বাটনে চাপ দিলে মাইক ১০০% কাজ করবে।'
          );
        } else {
          setErrorMsg(
            'মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজারের অ্যাড্রেস বারের পাশের আইকন থেকে মাইক্রোফোন Allow দিন।'
          );
        }
      }
    }
  };

  const handleMicPointerDown = () => {
    lastPointerDownMsRef.current = Date.now();
    if (micPermissionState !== 'granted') {
      if (!sending && !requestingMic) {
        pendingPermissionPointerRef.current = true;
      }
      return;
    }
    if (recording) {
      stopOnPointerUpRef.current = true;
      return;
    }
    if (sending || requestingMic) return;
    stopOnPointerUpRef.current = false;
    isHoldGestureRef.current = true;
    pressStartMsRef.current = Date.now();
    void beginRecordingSession();
  };

  const handleMicPointerUp = () => {
    if (micPermissionState !== 'granted') {
      if (pendingPermissionPointerRef.current) {
        pendingPermissionPointerRef.current = false;
        permissionTriggeredAtMsRef.current = Date.now();
        void requestMicPermission();
      }
      return;
    }
    if (stopOnPointerUpRef.current) {
      stopOnPointerUpRef.current = false;
      stopAndSendRecording();
      return;
    }
    if (!isHoldGestureRef.current) return;
    isHoldGestureRef.current = false;

    const heldMs = Date.now() - pressStartMsRef.current;
    if (heldMs >= 450 && mediaRecorderRef.current?.state === 'recording') {
      stopAndSendRecording();
    }
  };

  const handleMicPointerCancel = () => {
    pendingPermissionPointerRef.current = false;
    stopOnPointerUpRef.current = false;
    isHoldGestureRef.current = false;
  };

  const handleMicClick = () => {
    if (micPermissionState !== 'granted') {
      if (Date.now() - permissionTriggeredAtMsRef.current < 700) return;
      permissionTriggeredAtMsRef.current = Date.now();
      void requestMicPermission();
      return;
    }
    if (Date.now() - lastPointerDownMsRef.current < 500) return;
    if (recording) {
      stopAndSendRecording();
    } else if (!sending && !requestingMic) {
      void beginRecordingSession();
    }
  };

  const cancelRecording = () => {
    isHoldGestureRef.current = false;
    stopOnPointerUpRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardRecordingRef.current = true;
      mediaRecorderRef.current.stop();
    } else {
      setRecording(false);
    }
  };

  const hasTextOrImage = Boolean(input.trim() || attachedImageBase64);

  return (
    <div className="fixed bottom-[76px] right-3 sm:right-6 md:bottom-6 z-40 flex flex-col items-end">
      {open && (
        <section
          aria-label="এআই সেলসম্যান"
          className="mb-3 w-[calc(100vw-1.5rem)] sm:w-[400px] max-h-[65vh] sm:max-h-[72vh] bg-white border border-[#DDD5F0] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#7C3AED] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold truncate">{settings.storeName} সেলসম্যান</h2>
                <p className="text-[11px] text-violet-100 truncate">
                  লিখে, ছবি পাঠিয়ে বা মাইক ধরে কথা বলুন
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (voiceReplyEnabled) stopPlayback();
                  setVoiceReplyEnabled((v) => !v);
                }}
                aria-label={voiceReplyEnabled ? 'ভয়েস উত্তর বন্ধ করুন' : 'ভয়েস উত্তর চালু করুন'}
                title={voiceReplyEnabled ? 'ভয়েস উত্তর চালু আছে' : 'ভয়েস উত্তর বন্ধ'}
                className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors ${
                  voiceReplyEnabled
                    ? 'bg-white/20 text-white'
                    : 'text-violet-200 hover:text-white hover:bg-white/15'
                }`}
              >
                {voiceReplyEnabled ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  setOpen(false);
                }}
                aria-label="এআই সেলসম্যান বন্ধ করুন"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-violet-100 hover:text-white hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Toggleable Quick Customer Commands */}
          {showQuickChips && (
            <div className="px-3.5 py-2.5 bg-[#F8F6FD] border-b border-[#DDD5F0] flex items-center gap-1.5 overflow-x-auto">
              {['অডিও গ্যাজেট দেখাও', 'Cloth item ase?', 'কথা বলে অর্ডার করবো', 'আমার ব্যাগ খোলো'].map(
                (cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    onClick={() => void sendMessage(cmd)}
                    className="px-2.5 py-1.5 text-[11px] font-medium bg-white border border-[#D8CFF0] rounded-md text-[#3D3554] hover:border-[#7C3AED] hover:text-[#7C3AED] transition-colors whitespace-nowrap shrink-0"
                  >
                    {cmd}
                  </button>
                )
              )}
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F6F4FA]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                    msg.role === 'user'
                      ? 'bg-[#7C3AED] text-white'
                      : 'bg-white text-[#1D1829] border border-[#E5DFF3]'
                  }`}
                >
                  {msg.imagePreview && (
                    <img
                      src={msg.imagePreview}
                      alt="পাঠানো ছবি"
                      className="w-40 max-h-32 object-cover rounded-lg mb-1.5 border border-white/20"
                    />
                  )}
                  {msg.isVoice && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-violet-100 mb-0.5">
                      <Mic className="w-2.5 h-2.5" />
                      ভয়েস
                    </span>
                  )}
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                  {msg.role === 'model' && (
                    <div className="mt-1.5 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          if (speakingMsgId === msg.id) {
                            stopPlayback();
                          } else {
                            void speakText(msg.id, msg.text);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#6E6687] hover:text-[#7C3AED] transition-colors"
                      >
                        {speakingMsgId === msg.id ? (
                          <>
                            <Square className="w-2.5 h-2.5 fill-current" />
                            থামান
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3 h-3" />
                            শুনুন
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {msg.executedLabels && msg.executedLabels.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[85%]">
                    {msg.executedLabels.map((label, idx) => (
                      <span
                        key={`${msg.id}-act-${idx}`}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5"
                      >
                        <Check className="w-3 h-3" />
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-start">
                <div className="bg-white border border-[#E5DFF3] rounded-2xl px-3.5 py-2.5 text-xs text-[#3D3554] shadow-2xs space-y-1">
                  {queueSerial !== null && queueSerial > 0 ? (
                    <>
                      <p className="font-semibold text-[#7C3AED]">
                        আপনার সিরিয়াল নম্বর: {queueSerial} ({toBengaliDigits(queueSerial)})
                      </p>
                      <p className="text-[11px] text-[#574F6E]">
                        একসাথে ৫ জন ক্রেতাকে সেবা দেওয়া হচ্ছে। আপনার পালার জন্য অনুগ্রহ করে অপেক্ষা করুন...
                      </p>
                    </>
                  ) : (
                    <p>উত্তর তৈরি হচ্ছে...</p>
                  )}
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Pinned Mic Permission / Error / Info Strip (Always Visible Above Composer) */}
          {(requestingMic || infoMsg || errorMsg) && (
            <div className="px-3 py-2 bg-[#F6F4FA] border-t border-[#E5DFF3] space-y-1.5">
              {requestingMic && (
                <div className="p-2 rounded-lg bg-[#F4EEFF] border border-[#D8CFF0] text-[11px] text-[#4C1D95]">
                  মাইক্রোফোন চালু হচ্ছে — ব্রাউজারের Allow বাটনে চাপ দিন...
                </div>
              )}
              {infoMsg && (
                <div className="p-2 rounded-lg bg-[#F4EEFF] border border-[#D8CFF0] text-[11px] text-[#4C1D95] flex items-center justify-between gap-2">
                  <span>{infoMsg}</span>
                  <button
                    type="button"
                    onClick={() => setInfoMsg('')}
                    aria-label="বার্তা বন্ধ করুন"
                    className="text-[#6E6687] hover:text-[#1D1829] shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p>{errorMsg}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setMicDeniedInIframe(false);
                      }}
                      aria-label="ত্রুটি বন্ধ করুন"
                      className="text-red-500 hover:text-red-700 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {micDeniedInIframe && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#7C3AED] text-white font-semibold hover:bg-[#6D28D9]"
                    >
                      নতুন ট্যাবে খুলুন
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Attached Image Preview Strip */}
          {attachedImagePreview && (
            <div className="px-3.5 py-2 bg-[#F6F4FA] border-t border-[#E5DFF3] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={attachedImagePreview}
                  alt="সংযুক্ত ছবি"
                  className="w-10 h-10 rounded-lg object-cover border border-[#DDD5F0]"
                />
                <span className="text-[11px] text-[#3D3554] truncate">ছবি যুক্ত করা হয়েছে</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAttachedImageBase64('');
                  setAttachedImagePreview('');
                }}
                aria-label="ছবি বাদ দিন"
                className="p-1 text-[#6E6687] hover:text-red-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Bottom Composer Bar (WhatsApp-style Hold-to-Record Mic + Pill Composer) */}
          <div className="p-2.5 bg-[#F6F4FA] border-t border-[#E5DFF3]">
            {/* Hidden file inputs */}
            <input
              ref={attachInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageFileSelect}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleImageFileSelect}
              className="hidden"
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="flex items-center gap-2"
            >
              {recording ? (
                <div className="flex-1 h-12 pl-3.5 pr-2 rounded-full bg-white border border-[#D8CFF0] shadow-xs flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                    <span className="text-xs font-medium text-[#1D1829] tabular-nums truncate">
                      {recordingSeconds}সে. · বলুন
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={cancelRecording}
                      className="text-[11px] font-medium text-red-600 hover:underline px-1.5 py-1"
                    >
                      বাতিল
                    </button>
                    <button
                      type="button"
                      onClick={stopAndSendRecording}
                      className="px-3 py-1 rounded-full bg-[#7C3AED] text-white text-[11px] font-medium hover:bg-[#6D28D9]"
                    >
                      পাঠান
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 h-12 pl-2 pr-2 rounded-full bg-white border border-[#E2DCEB] shadow-2xs flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowQuickChips((v) => !v)}
                    aria-label="দ্রুত প্রশ্ন"
                    title="দ্রুত প্রশ্ন"
                    className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors shrink-0 ${
                      showQuickChips
                        ? 'text-[#7C3AED] bg-[#F4EEFF]'
                        : 'text-[#6E6687] hover:text-[#1D1829]'
                    }`}
                  >
                    <Smile className="w-[18px] h-[18px]" />
                  </button>

                  <input
                    type="text"
                    maxLength={2000}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="মেসেজ লিখুন..."
                    aria-label="এআই সেলসম্যানের জন্য কমান্ড"
                    className="flex-1 min-w-0 bg-transparent text-[13px] text-[#1D1829] placeholder:text-[#847B9D] focus:outline-none px-1"
                  />

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => attachInputRef.current?.click()}
                    aria-label="ছবি সংযুক্ত করুন"
                    title="ছবি সংযুক্ত করুন"
                    className="w-8 h-8 flex items-center justify-center rounded-full text-[#6E6687] hover:text-[#1D1829] disabled:opacity-40 transition-colors shrink-0"
                  >
                    <Paperclip className="w-[18px] h-[18px]" />
                  </button>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => cameraInputRef.current?.click()}
                    aria-label="ক্যামেরা দিয়ে ছবি দিন"
                    title="ক্যামেরা দিয়ে ছবি দিন"
                    className="w-8 h-8 flex items-center justify-center rounded-full text-[#6E6687] hover:text-[#1D1829] disabled:opacity-40 transition-colors shrink-0"
                  >
                    <Camera className="w-[18px] h-[18px]" />
                  </button>
                </div>
              )}

              {hasTextOrImage && !recording ? (
                <button
                  type="submit"
                  disabled={sending}
                  aria-label="মেসেজ পাঠান"
                  className="w-12 h-12 flex items-center justify-center rounded-full bg-[#111827] text-white hover:bg-[#1F2937] disabled:opacity-40 transition-transform active:scale-95 shadow-md shrink-0"
                >
                  <Send className="w-5 h-5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={sending || requestingMic}
                  onPointerDown={handleMicPointerDown}
                  onPointerUp={handleMicPointerUp}
                  onPointerCancel={handleMicPointerCancel}
                  onClick={handleMicClick}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label={
                    micPermissionState !== 'granted'
                      ? 'মাইক্রোফোন অনুমতি নিতে ক্লিক করুন'
                      : recording
                        ? 'ভয়েস রেকর্ড পাঠান'
                        : 'চেপে ধরে বা ট্যাপ করে ভয়েস রেকর্ড করুন'
                  }
                  title={
                    micPermissionState !== 'granted'
                      ? 'মাইক্রোফোনের অনুমতি দিতে ক্লিক করুন'
                      : 'চেপে ধরে কথা বলুন অথবা ট্যাপ করে কথা বলে পাঠান'
                  }
                  className={`relative w-12 h-12 flex items-center justify-center rounded-full text-white transition-transform shadow-md shrink-0 select-none touch-none ${
                    recording
                      ? 'bg-red-600 scale-110 ring-4 ring-red-500/25'
                      : micPermissionState === 'granted'
                        ? 'bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-95'
                        : 'bg-[#111827] hover:bg-[#1F2937] active:scale-95'
                  } disabled:opacity-40`}
                >
                  {recording ? <Send className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  {!recording && (
                    <span
                      className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#F6F4FA] ${
                        micPermissionState === 'granted'
                          ? 'bg-emerald-500'
                          : micPermissionState === 'denied'
                            ? 'bg-red-500'
                            : 'bg-amber-400'
                      }`}
                    />
                  )}
                </button>
              )}
            </form>
            <p className="mt-1.5 px-2 text-[10px] text-[#6E6687] text-center">
              {recording
                ? 'কথা বলছেন... হাত ছেড়ে দিলে এআই-তে পাঠানো হবে'
                : micPermissionState === 'granted'
                  ? 'মাইক প্রস্তুত — চেপে ধরে কথা বলুন, ছেড়ে দিলে এআই-তে যাবে'
                  : 'ভয়েস দিতে প্রথমে মাইক বাটনে ক্লিক করে অনুমতি দিন'}
            </p>
          </div>
        </section>
      )}

      {/* WhatsApp Direct Message Button (Above AI Salesman) */}
      <a
        href={`https://wa.me/8801913821910?text=${encodeURIComponent(
          `আসসালামু আলাইকুম, আমি ${settings.storeName} থেকে পণ্যের তথ্য জানতে চাই।`
        )}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="হোয়াটসঅ্যাপে মেসেজ করুন: 01913821910"
        className="mb-2.5 h-11 px-4 inline-flex items-center gap-2 bg-[#15803D] text-white rounded-xl shadow-lg border border-emerald-600/30 hover:bg-[#166534] transition-transform duration-150 active:scale-[0.98] whitespace-nowrap"
      >
        <WhatsAppIcon className="w-5 h-5 shrink-0" />
        <span className="text-xs font-mono font-semibold tabular-nums">01913821910</span>
      </a>

      {/* Corner Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'সেলসম্যান ছোট করুন' : 'এআই সেলসম্যান খুলুন'}
        className="h-12 px-4 inline-flex items-center gap-2.5 bg-white text-[#1D1829] rounded-xl shadow-lg border border-[#D8CFF0] hover:bg-[#F7F4FD] transition-transform duration-150 active:scale-[0.98] whitespace-nowrap"
      >
        {open ? (
          <>
            <X className="w-4 h-4 text-[#574F6E]" />
            <span className="text-xs font-medium">সেলসম্যান বন্ধ করুন</span>
          </>
        ) : (
          <>
            <span className="w-6 h-6 rounded-md bg-[#7C3AED] flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 text-white" />
            </span>
            <span className="text-xs font-medium">এআই সেলসম্যান</span>
            <MessageSquare className="w-3.5 h-3.5 text-[#7C3AED]" />
          </>
        )}
      </button>
    </div>
  );
}
