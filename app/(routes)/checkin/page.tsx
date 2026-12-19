'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { awardCoins } from '@/lib/coins';
import CoinEarnAnimation from '@/components/CoinEarnAnimation';
import RedFlagScreen from '@/components/RedFlagScreen';
import { CheckinMessageItem, CheckinMealSummary, CheckinCravingSummary } from '@/app/api/chat/checkin/route';

interface ChatMessage {
  id: string;
  sender: 'user' | 'model';
  text: string;
  timestamp: string;
  isCrisis?: boolean;
}

export default function NightCheckinPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome_1',
      sender: 'model',
      text: 'Shubh ratri dost! 🌙 Kaisa raha aaj ka din? Feeling relaxed, thoda stressed, ya bedtime cravings ho rahi hain? Koi guilt nahi — let’s reflect together!',
      timestamp: 'Just now',
    },
  ]);

  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeRedFlag, setActiveRedFlag] = useState<{ reason?: string; matchedWord?: string } | null>(null);

  const uid = 'demo_user_101';
  const msgIdCounter = useRef(0);

  // Today's personalized context initialized from storage
  const [todayMeals] = useState<CheckinMealSummary[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = JSON.parse(localStorage.getItem(`glucoquest_meals_${uid}`) || '[]');
        return Array.isArray(stored) ? stored.slice(0, 3) : [];
      } catch {
        return [];
      }
    }
    return [];
  });

  const [todayCravings] = useState<CheckinCravingSummary[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = JSON.parse(localStorage.getItem(`glucoquest_cravings_${uid}`) || '[]');
        return Array.isArray(stored) ? stored.slice(0, 3) : [];
      } catch {
        return [];
      }
    }
    return [];
  });

  // Checkin completion & coins
  const [checkinCompleted, setCheckinCompleted] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const lastCheckinDate = localStorage.getItem(`glucoquest_checkin_date_${uid}`);
      return lastCheckinDate === new Date().toDateString();
    }
    return false;
  });
  const [earnedCoins, setEarnedCoins] = useState<number>(0);
  const [showCoinAnimation, setShowCoinAnimation] = useState<boolean>(false);
  const [coinMessage, setCoinMessage] = useState<string>('');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll to bottom of messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const completeCheckin = useCallback(async () => {
    if (checkinCompleted) return;

    try {
      const result = await awardCoins(uid, 'night_checkin');
      setCheckinCompleted(true);

      if (typeof window !== 'undefined') {
        localStorage.setItem(`glucoquest_checkin_date_${uid}`, new Date().toDateString());
      }

      if (result.success && result.coinsAwarded > 0) {
        setEarnedCoins(result.coinsAwarded);
        setShowCoinAnimation(true);
        setCoinMessage('+10 Coins Awarded for Night Reflection! 🪙');
      } else {
        setCoinMessage(result.message || 'Check-in completed for today!');
      }
    } catch (err) {
      console.warn('Error awarding checkin coins:', err);
    }
  }, [checkinCompleted, uid]);

  const handleSendMessage = useCallback(async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || isLoading) return;

    setInputText('');

    const nextId = ++msgIdCounter.current;
    const userMsg: ChatMessage = {
      id: `usr_${nextId}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    setIsLoading(true);

    try {
      const historyPayload: CheckinMessageItem[] = newHistory
        .filter((m) => !m.isCrisis)
        .slice(-6)
        .map((m) => ({
          role: m.sender,
          text: m.text,
        }));

      const res = await fetch('/api/chat/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
          todayMeals,
          todayCravings,
          uid,
        }),
      });

      const data = await res.json();

      if (data.redFlag) {
        setActiveRedFlag({
          reason: data.reason,
          matchedWord: data.matchedWord,
        });
      }

      const botId = ++msgIdCounter.current;
      const botMsg: ChatMessage = {
        id: `bot_${botId}`,
        sender: 'model',
        text: data.reply || 'Thanks for sharing, dost! Take deep breaths and rest well.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isCrisis: Boolean(data.crisis),
      };

      setMessages((prev) => [...prev, botMsg]);

      // Automatically award check-in coins after 2 meaningful user exchanges if not yet claimed today
      if (!checkinCompleted && newHistory.filter((m) => m.sender === 'user').length >= 2) {
        completeCheckin();
      }
    } catch (err) {
      console.error('Chat error:', err);
      const errId = ++msgIdCounter.current;
      const fallbackMsg: ChatMessage = {
        id: `bot_err_${errId}`,
        sender: 'model',
        text: 'Internet thoda slow lag raha hai dost, but remember: listening to your body and getting 7+ hours of good sleep is key for steady glucose tomorrow!',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  }, [inputText, isLoading, messages, todayMeals, todayCravings, uid, checkinCompleted, completeCheckin]);

  const quickPrompts = [
    'Dinner thoda heavy tha aaj 🍛',
    'Bohot office stress tha 😣',
    'Late night meetha craving ho rahi hai 🍫',
    'Fridge raid karne ka man ho raha hai 🧊',
    'Post-dinner 10 min walk kiya! 🚶‍♂️',
  ];

  return (
    <div className="flex flex-col h-screen max-w-[390px] mx-auto bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950 text-white select-none">
      {/* Red Flag Screen Interception */}
      {activeRedFlag && (
        <RedFlagScreen
          reason={activeRedFlag.reason}
          matchedWord={activeRedFlag.matchedWord}
          onAcknowledge={() => setActiveRedFlag(null)}
        />
      )}

      {/* Coin Earn Animation Overlay */}
      {showCoinAnimation && (
        <CoinEarnAnimation
          amount={earnedCoins || 10}
          reason="Night Check-in Completed"
          show={showCoinAnimation}
          onComplete={() => setShowCoinAnimation(false)}
        />
      )}

      {/* Header */}
      <header className="px-4 pt-4 pb-3 bg-slate-950/90 border-b border-indigo-900/40 flex items-center justify-between z-20 shrink-0">
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 flex items-center justify-center text-slate-300 text-sm transition-all"
          >
            ←
          </Link>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base">🌙</span>
              <h1 className="text-sm font-bold text-white tracking-tight">Night Check-in</h1>
            </div>
            <p className="text-[10px] text-teal-300 font-medium">Warm Dost • Hinglish • Zero Guilt</p>
          </div>
        </div>

        {/* Check-in status / Coin badge */}
        <div>
          {checkinCompleted ? (
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
              ✓ Done +10🪙
            </span>
          ) : (
            <button
              type="button"
              onClick={completeCheckin}
              className="px-2.5 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-amber-950 text-[10px] font-black transition-all shadow-sm"
            >
              Finish &amp; Claim +10🪙
            </button>
          )}
        </div>
      </header>

      {/* Today's Context Pill (if meals or cravings are logged) */}
      {(todayMeals.length > 0 || todayCravings.length > 0) && (
        <div className="px-4 py-1.5 bg-indigo-950/70 border-b border-indigo-900/30 flex items-center gap-2 overflow-x-auto text-[10px] text-indigo-200 shrink-0">
          <span className="font-bold text-teal-300 shrink-0">Today&apos;s Memory:</span>
          {todayMeals.length > 0 && (
            <span className="truncate">
              🍽️ {todayMeals[0].items?.map((i) => i.name).slice(0, 2).join(', ')}
            </span>
          )}
          {todayCravings.length > 0 && (
            <span className="truncate text-amber-200">
              • 🍏 Swap: {todayCravings[0].chosenSwap || todayCravings[0].cravingName}
            </span>
          )}
        </div>
      )}

      {/* Notification Toast for Coins */}
      {coinMessage && (
        <div className="bg-amber-500 text-amber-950 px-3 py-1.5 text-center text-xs font-bold shrink-0 animate-fadeIn flex justify-between items-center">
          <span>{coinMessage}</span>
          <button onClick={() => setCoinMessage('')} className="text-amber-950 font-black ml-2">
            ✕
          </button>
        </div>
      )}

      {/* Chat Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 scroll-smooth">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'} animate-fadeIn`}
          >
            {/* Sender Label */}
            <span className="text-[10px] text-slate-400 mb-1 px-1">
              {msg.sender === 'user' ? 'You' : 'Dost Companion 🦉'} • {msg.timestamp}
            </span>

            {/* Bubble */}
            {msg.isCrisis ? (
              // Caring Crisis Message with 1-tap Help
              <div className="w-full p-4 rounded-2xl bg-rose-950/90 border-2 border-rose-500 text-rose-100 shadow-xl space-y-3">
                <div className="flex items-center gap-2 text-rose-300 font-bold text-sm">
                  <span>❤️</span> We Are Here For You
                </div>
                <div className="text-xs leading-relaxed whitespace-pre-line text-rose-100">
                  {msg.text}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-rose-800/80">
                  <a
                    href="tel:14416"
                    className="py-2.5 px-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs text-center shadow-md flex items-center justify-center gap-1.5"
                  >
                    <span>📞</span> Call Tele-MANAS (14416)
                  </a>
                  <a
                    href="tel:112"
                    className="py-2.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-rose-300 border border-rose-500/50 font-bold text-xs text-center flex items-center justify-center gap-1.5"
                  >
                    <span>🚨</span> Call Emergency (112)
                  </a>
                </div>
              </div>
            ) : (
              <div
                className={`max-w-[85%] p-3.5 rounded-2xl text-xs leading-relaxed shadow-md ${
                  msg.sender === 'user'
                    ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white rounded-br-none'
                    : 'bg-slate-800/90 border border-slate-700/80 text-slate-100 rounded-bl-none'
                }`}
              >
                {msg.text}
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 text-slate-400 text-xs py-1 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-teal-400 animate-bounce" />
            <span className="w-2 h-2 rounded-full bg-teal-400 animate-bounce [animation-delay:0.2s]" />
            <span className="w-2 h-2 rounded-full bg-teal-400 animate-bounce [animation-delay:0.4s]" />
            <span className="text-[11px] text-teal-300 font-medium">Dost is typing...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Suggestion Chips */}
      <div className="px-3 py-2 overflow-x-auto flex gap-1.5 shrink-0 bg-slate-950/60 no-scrollbar">
        {quickPrompts.map((prompt, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSendMessage(prompt)}
            disabled={isLoading}
            className="whitespace-nowrap px-3 py-1.5 rounded-full bg-slate-800/90 hover:bg-slate-700 active:scale-[0.98] text-[11px] font-medium text-teal-200 border border-indigo-900/60 transition-all shadow-sm"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="p-3 bg-slate-950 border-t border-indigo-900/40 flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Dost se baat karo (e.g. dinner kaisa raha)..."
          disabled={isLoading}
          className="flex-1 py-2.5 px-3.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-teal-400"
        />

        <button
          type="submit"
          disabled={!inputText.trim() || isLoading}
          className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 active:scale-[0.98] disabled:opacity-40 text-slate-950 font-black text-xs transition-all shadow-md"
        >
          Send
        </button>
      </form>
    </div>
  );
}
