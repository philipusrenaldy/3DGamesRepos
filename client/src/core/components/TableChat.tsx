import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { ChatMessage } from '@3dgames/shared';

interface TableChatProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  compact?: boolean;
}

export const TableChat: React.FC<TableChatProps> = ({
  messages,
  onSend,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };

  if (compact) {
    return (
      <div className="pointer-events-auto relative">
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#071611]/90 hover:bg-[#102b21] active:scale-95 backdrop-blur-md border border-emerald-400/35 px-2.5 py-1.5 text-xs font-bold text-emerald-200 shadow-xl transition"
            aria-label="Buka Chat Meja"
          >
            <MessageSquare className="w-4 h-4" />
            {messages.length > 0 && (
              <span className="rounded-full bg-emerald-500/25 px-1.5 py-0.2 font-mono text-[10px] text-emerald-200">
                {messages.length}
              </span>
            )}
          </button>
        ) : (
          <div className="w-64 max-w-[78vw] rounded-2xl bg-[#071611]/95 backdrop-blur-md border border-emerald-400/40 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-200">
                <MessageSquare className="w-3.5 h-3.5" />
                Chat Meja ({messages.length})
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10"
                aria-label="Tutup Chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="h-32 overflow-y-auto px-3 py-2 space-y-1.5 text-xs leading-snug">
              {messages.length === 0 && (
                <p className="text-slate-500 italic">Belum ada pesan di meja ini.</p>
              )}
              {messages.map((msg) => (
                <div key={msg.id} className={msg.isSystem ? 'text-amber-300/90 italic' : 'text-slate-100'}>
                  {msg.isSystem ? (
                    <span>{msg.text}</span>
                  ) : (
                    <>
                      <span className="font-bold text-emerald-300">{msg.senderName}: </span>
                      <span>{msg.text}</span>
                    </>
                  )}
                </div>
              ))}
              <div ref={endRef} />
            </div>
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-1.5 border-t border-white/10 p-1.5 bg-black/25"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={200}
                placeholder="Tulis pesan..."
                className="flex-1 min-w-0 rounded-lg bg-black/40 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-400"
              />
              <button
                type="submit"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#051a12] transition"
                aria-label="Kirim pesan"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pointer-events-auto w-72 max-w-[85vw]">
      <div className="rounded-2xl bg-[#071611]/90 backdrop-blur-md border border-emerald-400/25 shadow-2xl overflow-hidden">
        <button
          onClick={() => setOpen((v) => !v)}
          className="w-full flex items-center justify-between px-3.5 py-2.5 text-[13px] font-bold text-emerald-200 hover:bg-emerald-500/10 transition"
        >
          <span className="inline-flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            Chat Meja ({messages.length})
          </span>
          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>

        {open && (
          <div className="border-t border-white/10">
            <div className="h-44 overflow-y-auto px-3.5 py-2.5 space-y-2 text-[13px] leading-relaxed">
              {messages.length === 0 && (
                <p className="text-slate-500 italic">Belum ada pesan di meja ini.</p>
              )}
              {messages.map((msg) => (
                <div key={msg.id} className={msg.isSystem ? 'text-amber-300/90 italic' : 'text-slate-100'}>
                  {msg.isSystem ? (
                    <span>{msg.text}</span>
                  ) : (
                    <>
                      <span className="font-bold text-emerald-300">{msg.senderName}: </span>
                      <span>{msg.text}</span>
                    </>
                  )}
                </div>
              ))}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-1.5 border-t border-white/10 p-2 bg-black/25"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={200}
                placeholder="Tulis pesan..."
                className="flex-1 min-w-0 rounded-lg bg-black/40 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-400"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 hover:bg-emerald-400 p-1.5 text-[#051a12] transition"
                aria-label="Kirim pesan"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
