import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage, MessageRole } from '../types';
import { generateResponse, generateSpeech } from '../services/geminiService';
import { ThinkingDots } from './ThinkingDots';
import { blobToBase64 } from '../services/audioUtils';

interface ChatInterfaceProps {
  onStartLive: () => void;
}

export const ChatInterface: React.FC<ChatInterfaceProps> = ({ onStartLive }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      role: MessageRole.MODEL,
      text: "Hi Uyên! 👋 I'm your Super-Mentor! Ready to crush that 7.0? 🚀 Drop a reading passage, a vocab word, or just say 'HELP'!",
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [audioPlayingId, setAudioPlayingId] = useState<string | null>(null);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async () => {
    if ((!input.trim() && !selectedImage) || isLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: MessageRole.USER,
      text: input,
      image: selectedImage || undefined,
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setSelectedImage(null);
    setIsLoading(true);

    try {
      // Build simple history for context
      const history = messages.map(m => ({
        role: m.role,
        parts: [{ text: m.text }]
      }));

      const response = await generateResponse(userMsg.text, userMsg.image, history);
      
      const aiMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: MessageRole.MODEL,
        text: response.text,
        groundingSources: response.grounding
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (error) {
      console.error(error);
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: MessageRole.MODEL,
        text: "Oof! My brain tripped over a grammar wire. Try asking again! 🤕"
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const base64 = await blobToBase64(file);
      setSelectedImage(base64);
    }
  };

  const playTTS = async (msgId: string, text: string) => {
    if (audioPlayingId) return; // Prevent overlapping
    setAudioPlayingId(msgId);

    try {
      const base64Audio = await generateSpeech(text);
      if (base64Audio) {
        if (!audioContextRef.current) {
          audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        }
        
        const audioCtx = audioContextRef.current;
        // Decode
        const binaryString = atob(base64Audio);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        const audioBuffer = await audioCtx.decodeAudioData(bytes.buffer);
        
        const source = audioCtx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioCtx.destination);
        source.onended = () => setAudioPlayingId(null);
        source.start();
      } else {
         setAudioPlayingId(null);
      }
    } catch (e) {
      console.error("TTS Playback error", e);
      setAudioPlayingId(null);
    }
  };

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto bg-white shadow-xl rounded-none md:rounded-2xl overflow-hidden relative">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-4 flex justify-between items-center text-white shrink-0">
        <div>
          <h1 className="text-xl font-bold">Super-Mentor IELTS 🎓</h1>
          <p className="text-xs opacity-90">Target: 7.0 (March) • Mode: ELI5</p>
        </div>
        <button 
          onClick={onStartLive}
          className="bg-yellow-400 hover:bg-yellow-300 text-indigo-900 font-bold py-2 px-4 rounded-full shadow-lg transform transition hover:scale-105 flex items-center gap-2"
        >
          <span>🎙️</span> Practice Speaking
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50 custom-scrollbar">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === MessageRole.USER ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] md:max-w-[70%] p-4 rounded-2xl shadow-sm ${
              msg.role === MessageRole.USER 
                ? 'bg-indigo-100 text-indigo-900 rounded-tr-none' 
                : 'bg-white border-2 border-purple-100 text-slate-800 rounded-tl-none'
            }`}>
              {msg.image && (
                <img src={`data:image/jpeg;base64,${msg.image}`} alt="Upload" className="w-48 h-auto rounded-lg mb-2 object-cover border-2 border-indigo-200" />
              )}
              
              <div className="whitespace-pre-wrap leading-relaxed text-sm md:text-base font-medium">
                {msg.text}
              </div>

              {/* Grounding Sources */}
              {msg.groundingSources && msg.groundingSources.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
                  <p className="font-bold mb-1">🔍 Found online:</p>
                  <div className="flex flex-wrap gap-2">
                    {msg.groundingSources.map((source, idx) => (
                       source.web && (
                         <a key={idx} href={source.web.uri} target="_blank" rel="noreferrer" className="text-blue-500 hover:underline bg-blue-50 px-2 py-1 rounded">
                           {source.web.title}
                         </a>
                       )
                    ))}
                  </div>
                </div>
              )}

              {/* TTS Button */}
              {msg.role === MessageRole.MODEL && (
                 <button 
                   onClick={() => playTTS(msg.id, msg.text)}
                   disabled={!!audioPlayingId}
                   className={`mt-2 text-xs flex items-center gap-1 font-bold ${audioPlayingId === msg.id ? 'text-indigo-400' : 'text-indigo-600 hover:text-indigo-800'}`}
                 >
                   {audioPlayingId === msg.id ? '🔊 Reading...' : '🔈 Read to me'}
                 </button>
              )}
            </div>
          </div>
        ))}
        
        {isLoading && (
          <div className="flex justify-start">
             <div className="bg-white p-4 rounded-2xl rounded-tl-none border-2 border-purple-50 shadow-sm">
               <ThinkingDots />
             </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white border-t border-gray-100 shrink-0">
        {selectedImage && (
          <div className="mb-2 inline-block relative">
            <span className="bg-indigo-100 text-indigo-800 text-xs px-2 py-1 rounded-full flex items-center gap-1">
              📷 Image attached 
              <button onClick={() => setSelectedImage(null)} className="ml-1 font-bold hover:text-red-500">×</button>
            </span>
          </div>
        )}
        <div className="flex gap-2">
          <input 
            type="file" 
            accept="image/*" 
            ref={fileInputRef} 
            className="hidden"
            onChange={handleFileChange}
          />
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="p-3 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition"
            title="Upload homework/image"
          >
            📎
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
            placeholder="Ask about grammar, vocab, or send a reading passage..."
            className="flex-1 bg-gray-50 border-0 rounded-xl p-3 focus:ring-2 focus:ring-indigo-300 resize-none outline-none text-sm md:text-base"
            rows={1}
            style={{ minHeight: '48px', maxHeight: '120px' }}
          />
          <button 
            onClick={handleSendMessage}
            disabled={(!input.trim() && !selectedImage) || isLoading}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl px-5 py-2 font-bold transition shadow-md"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
};