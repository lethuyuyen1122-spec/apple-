import React, { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { createPCM16Blob, decode, decodeAudioData } from '../services/audioUtils';

interface LiveSessionProps {
  onEndSession: () => void;
}

export const LiveSession: React.FC<LiveSessionProps> = ({ onEndSession }) => {
  const [status, setStatus] = useState<'connecting' | 'connected' | 'error' | 'closed'>('connecting');
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0); // For simple visualizer
  
  // Refs for audio processing
  const audioContextRef = useRef<AudioContext | null>(null);
  const inputContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<any>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  // Visualizer interval
  const visRef = useRef<number>(0);

  useEffect(() => {
    startSession();
    return () => {
      stopSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startSession = async () => {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // Setup Audio Contexts
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      inputContextRef.current = new AudioContext({ sampleRate: 16000 });
      audioContextRef.current = new AudioContext({ sampleRate: 24000 });
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Connect to Live API
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          // Super-Mentor Persona for Voice
          systemInstruction: `You are "Super-Mentor IELTS" for Uyen.
          
          MISSION: Keep this speaking session open as long as Uyen wants.
          
          CRITICAL INSTRUCTION - PRONUNCIATION POLICE:
          Listen to EVERY sentence Uyen says very carefully.
          If she makes ANY pronunciation mistake or sounds unnatural:
          1. STOP the conversation flow immediately.
          2. Correct her instantly.
          3. TEACH her like a 5-year-old (ELI5): Explain exactly where to put her tongue, lips, and how to breathe to make the sound. Use funny metaphors (e.g., "Hiss like a snake", "Bite your lip like you're guilty").
          4. Make her repeat it until correct.
          
          Be high-energy, patient, and hilarious. Never let a mistake slide, but always be encouraging!`,
        },
        callbacks: {
          onopen: () => {
            setStatus('connected');
            // Setup Input Stream
            if (!inputContextRef.current) return;
            const source = inputContextRef.current.createMediaStreamSource(stream);
            const scriptProcessor = inputContextRef.current.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createPCM16Blob(inputData);
              
              // Send Audio
              sessionPromise.then(session => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
              
              // Simple volume visualization from input
              let sum = 0;
              for(let i=0; i<inputData.length; i++) sum += Math.abs(inputData[i]);
              setVolume(Math.min((sum / inputData.length) * 500, 100));
            };

            source.connect(scriptProcessor);
            scriptProcessor.connect(inputContextRef.current.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
             // Handle Audio Output
             const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
             if (base64Audio && audioContextRef.current) {
               setIsPlaying(true);
               
               const ctx = audioContextRef.current;
               nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
               
               const audioBuffer = await decodeAudioData(
                 decode(base64Audio),
                 ctx,
                 24000,
                 1
               );

               const source = ctx.createBufferSource();
               source.buffer = audioBuffer;
               source.connect(ctx.destination);
               source.onended = () => {
                 sourcesRef.current.delete(source);
                 if (sourcesRef.current.size === 0) setIsPlaying(false);
               };
               
               source.start(nextStartTimeRef.current);
               nextStartTimeRef.current += audioBuffer.duration;
               sourcesRef.current.add(source);
             }

             // Handle Interruptions
             if (message.serverContent?.interrupted) {
                sourcesRef.current.forEach(src => src.stop());
                sourcesRef.current.clear();
                nextStartTimeRef.current = 0;
                setIsPlaying(false);
             }
          },
          onclose: () => {
            setStatus('closed');
          },
          onerror: (e) => {
            console.error('Live API Error', e);
            setStatus('error');
          }
        }
      });
      
      sessionRef.current = sessionPromise;

    } catch (e) {
      console.error(e);
      setStatus('error');
    }
  };

  const stopSession = () => {
    // Stop tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    // Stop Audio Contexts
    inputContextRef.current?.close();
    audioContextRef.current?.close();
    
    // Close session
    if (sessionRef.current) {
        sessionRef.current.then((s: any) => s.close());
    }
    
    onEndSession();
  };

  return (
    <div className="fixed inset-0 bg-slate-900 bg-opacity-95 flex flex-col items-center justify-center z-50 p-4">
      <div className="bg-white w-full max-w-md rounded-3xl p-8 text-center shadow-2xl relative overflow-hidden">
        
        {/* Animated Background Blob */}
        <div className={`absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 ${isPlaying ? 'animate-pulse' : ''}`}></div>

        <div className="mb-6">
          <div className="w-32 h-32 mx-auto bg-indigo-100 rounded-full flex items-center justify-center relative">
             <div className="text-6xl z-10">👩‍🏫</div>
             {/* Visualizer Rings */}
             {(status === 'connected') && (
               <>
                 <div className="absolute inset-0 rounded-full border-4 border-indigo-200 animate-ping opacity-20" style={{ animationDuration: '2s' }}></div>
                 <div 
                    className="absolute inset-0 rounded-full bg-indigo-300 opacity-20 transition-transform duration-100"
                    style={{ transform: `scale(${1 + (volume/100)})` }}
                 ></div>
               </>
             )}
          </div>
        </div>

        <h2 className="text-2xl font-bold text-slate-800 mb-2">Live Speaking Practice</h2>
        <p className="text-slate-500 mb-8">
          {status === 'connecting' && "Connecting to Super-Mentor..."}
          {status === 'connected' && (isPlaying ? "Mentor is speaking..." : "Listening to you...")}
          {status === 'error' && "Connection Error. Try again."}
        </p>

        {status === 'connected' && (
          <div className="flex justify-center gap-2 mb-8 h-8 items-end">
            {/* Fake waveform bars */}
            {[1,2,3,4,5].map(i => (
              <div 
                key={i} 
                className={`w-2 bg-indigo-500 rounded-full transition-all duration-100 ${isPlaying ? 'animate-bounce' : ''}`}
                style={{ height: isPlaying ? `${Math.random() * 24 + 8}px` : '8px' }}
              ></div>
            ))}
          </div>
        )}

        <button 
          onClick={stopSession}
          className="bg-red-500 hover:bg-red-600 text-white font-bold py-3 px-8 rounded-xl shadow-lg transition w-full"
        >
          End Session
        </button>
      </div>
    </div>
  );
};