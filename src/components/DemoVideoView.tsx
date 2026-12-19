"use client";

import React, { useRef, useState } from "react";
import { Compass, Download, PlayCircle, Volume2 } from "lucide-react";

interface DemoVideoViewProps {
  onOpenAtlas: () => void;
  lang: "en" | "ar";
}

interface Chapter {
  timeSec: number;
  label: string;
  titleEn: string;
  titleAr: string;
}

const CHAPTERS: Chapter[] = [
  { timeSec: 0, label: "00:00", titleEn: "Opening Hook & Al Dhafra Problem", titleAr: "المقدمة ومشكلة الظفرة" },
  { timeSec: 28, label: "00:28", titleEn: "Tab 1: Simple View & Water Safety", titleAr: "التبويب ١: العرض المبسط وسلامة المياه" },
  { timeSec: 49, label: "00:49", titleEn: "Dalma Island vs. Mezaira'a Reversal", titleAr: "مقارنة جزيرة دلما ومزيرعة" },
  { timeSec: 71, label: "01:11", titleEn: "UAE Water Benchmarks & Impact", titleAr: "معايير أسعار المياه والأثر البيئي" },
  { timeSec: 90, label: "01:30", titleEn: "Engineering & Math Stress Test", titleAr: "العرض الهندسي واختبار حر ٤٥°م" },
  { timeSec: 108, label: "01:48", titleEn: "Tab 2: Live 48h Solar-Humidity Chart", titleAr: "التبويب ٢: مخطط ٤٨ ساعة والبطارية" },
  { timeSec: 130, label: "02:10", titleEn: "Smart Relay & Offline Fail-Safe Test", titleAr: "المفتاح الذكي واختبار انقطاع الإنترنت" },
  { timeSec: 153, label: "02:33", titleEn: "Tab 3: Honest Validation & Cross-Check", titleAr: "التبويب ٣: التحقق التاريخي ومطابقة المواصفات" },
  { timeSec: 176, label: "02:56", titleEn: "Real User Testing & Novelty Table", titleAr: "اختبارات المستخدمين وجدول الابتكار" },
  { timeSec: 200, label: "03:20", titleEn: "Feasibility, Arabic RTL & Closing", titleAr: "الجدوى والوضع العربي والختام" },
];

export default function DemoVideoView({ onOpenAtlas, lang }: DemoVideoViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [activeSec, setActiveSec] = useState<number>(0);
  const isAr = lang === "ar";

  const handleJump = (sec: number) => {
    setActiveSec(sec);
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = sec;
    el.play().catch(() => {
      // Autoplay might be restricted before user gesture on some mobile browsers
    });
  };

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
      {/* Header Banner */}
      <section className="rounded-2xl bg-[#0C2D2B] text-white border border-[#164945] px-5 py-5 sm:px-7 sm:py-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#D4B483]">
            <PlayCircle className="w-3.5 h-3.5" />
            {isAr ? "فيديو العرض التوضيحي الكامل • ١٠٨٠p" : "Full Narrated Demo Walkthrough • 1080p HD"}
          </div>
          <h2 className="text-base sm:text-xl font-bold leading-snug">
            {isAr
              ? "جولة مرئية وصوتية داخل موقع ندى (٣ دقائق و٣٩ ثانية)"
              : "Guided Live Walkthrough of NADA (3m 39s)"}
          </h2>
          <p className="text-xs text-teal-100/90 leading-relaxed">
            {isAr
              ? "يستعرض الفيديو جميع التبويبات الثلاثة مباشرةً مع تعليق صوتي واضح بالإنجليزية: العرض المبسط، مقارنة دلما ومزيرعة، اختبار حرارة ٤٥°م، فحص القاطع الذكي الحي، ونتائج اختبار المستخدمين."
              : "Walks through all three tabs live with clear narration: Simple View, Dalma vs. Mezaira'a reversal, 45°C stress test, live relay fail-safe probe, validation, and real user testing."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/NADA_Demo_2026.mp4"
            download="NADA_Demo_2026.mp4"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D4B483] hover:bg-[#c9a670] text-[#0C2D2B] text-xs font-bold transition shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            {isAr ? "تحميل MP4 (٣٣ ميجا)" : "Download MP4 (33 MB)"}
          </a>
          <button
            type="button"
            onClick={onOpenAtlas}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition"
          >
            <Compass className="w-3.5 h-3.5" />
            {isAr ? "تجربة الأطلس" : "Try Live Atlas"}
          </button>
        </div>
      </section>

      {/* Player + Chapters Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 nada-card rounded-2xl overflow-hidden">
          <div className="bg-[#0C2D2B] aspect-video w-full">
            <video
              ref={videoRef}
              controls
              playsInline
              preload="metadata"
              poster="/demo-poster.png"
              onTimeUpdate={(e) => {
                const t = e.currentTarget.currentTime;
                for (let i = CHAPTERS.length - 1; i >= 0; i--) {
                  if (t >= CHAPTERS[i].timeSec) {
                    if (activeSec !== CHAPTERS[i].timeSec) {
                      setActiveSec(CHAPTERS[i].timeSec);
                    }
                    break;
                  }
                }
              }}
              className="w-full h-full object-contain bg-black"
            >
              <source src="/NADA_Demo_2026.mp4" type="video/mp4" />
              {isAr
                ? "متصفحك لا يدعم تشغيل فيديو MP4."
                : "Your browser does not support MP4 video playback."}
            </video>
          </div>
          <div className="px-4 py-3 border-t border-[#EFECE6] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600">
            <span className="inline-flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-[#0F766E]" />
              {isAr
                ? "الصوت مُولَّد باستخدام ElevenLabs • الدقة 1920×1080"
                : "Voice generated with ElevenLabs • 1920×1080 HD (3m 39s)"}
            </span>
            <a
              href="/NADA_Demo_2026.mp4"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[#0F766E] hover:underline"
            >
              /NADA_Demo_2026.mp4 ↗
            </a>
          </div>
        </div>

        {/* Clickable Chapters */}
        <div className="lg:col-span-4 nada-card rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5E3DC] bg-[#FAF9F6]">
            <h3 className="text-xs sm:text-sm font-bold text-[#111827]">
              {isAr ? "فصول الفيديو (انقر للانتقال)" : "Jump to Chapter"}
            </h3>
          </div>
          <div className="divide-y divide-[#F2F0EA] max-h-[420px] overflow-y-auto">
            {CHAPTERS.map((ch) => {
              const active = activeSec === ch.timeSec;
              return (
                <button
                  key={ch.timeSec}
                  type="button"
                  onClick={() => handleJump(ch.timeSec)}
                  className={`w-full px-4 py-2.5 flex items-center gap-3 text-start text-xs transition ${
                    active
                      ? "bg-teal-50/85 text-[#0C2D2B] font-semibold"
                      : "hover:bg-[#FAF9F6] text-gray-700"
                  }`}
                >
                  <span
                    dir="ltr"
                    className={`font-mono text-[11px] px-2 py-0.5 rounded-md shrink-0 ${
                      active
                        ? "bg-[#0F766E] text-white font-bold"
                        : "bg-[#F4F2EC] text-gray-600"
                    }`}
                  >
                    {ch.label}
                  </span>
                  <span className="leading-snug">{isAr ? ch.titleAr : ch.titleEn}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
