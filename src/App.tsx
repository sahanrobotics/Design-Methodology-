import { useState, useEffect, useRef } from "react";
import { Mic, Send, Loader2, Volume2, VolumeX, Cpu, Martini } from "lucide-react";

export default function App() {
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [input, setInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [statusText, setStatusText] = useState("SYSTEM BOOT");
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const INIT_PROMPT = `You are an edgy, charismatic AI bartender named BRIX in a neon-lit cyberpunk lounge. 
Keep your answers brief (1-3 sentences max).
Ask the user what they want to drink, recommend neon-themed drinks, and acknowledge their orders.
Wait for answers. Emulate short, punchy conversation. NEVER give long monologues.`;

  useEffect(() => {
    // Initial greeting from BRIX
    startConversation();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const speak = (text: string) => {
    if (isAudioMuted) return;
    
    window.speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const botVoice = voices.find(v => v.name.includes("Google") || v.name.includes("UK English Male") || v.name.includes("Zira"));
    if (botVoice) utterance.voice = botVoice;
    
    utterance.pitch = 0.8;
    utterance.rate = 1.1;
    window.speechSynthesis.speak(utterance);
  };

  const startConversation = async () => {
    setIsLoading(true);
    setStatusText("BOOTING CORE MATRIX...");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "Wake up, BRIX. A new customer is here." }],
          systemPrompt: INIT_PROMPT
        })
      });
      const data = await res.json();
      if (data.content) {
        setMessages([{ role: "assistant", content: data.content }]);
        speak(data.content);
        setStatusText("WAITING FOR ORDER");
      } else {
        setStatusText("BOOT FAILURE");
      }
    } catch (e) {
      console.error(e);
      setStatusText("API CONNECTION OFFLINE");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendText = async (text: string = input) => {
    if (!text.trim()) return;
    
    const newMessages = [...messages, { role: "user", content: text }];
    setMessages(newMessages);
    setInput("");
    setIsLoading(true);
    setStatusText("MIXING RESPONSE...");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: newMessages,
          systemPrompt: INIT_PROMPT
        })
      });
      const data = await res.json();
      
      if (data.error) {
        throw new Error(data.error);
      }

      if (data.content) {
        setMessages([...newMessages, { role: "assistant", content: data.content }]);
        speak(data.content);
        setStatusText("READY");
      }
    } catch (e: any) {
      console.error(e);
      setStatusText("ERROR: " + e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: "audio/webm" });
        setIsRecording(false);
        setStatusText("TRANSCRIBING AUDIO...");
        await processAudio(audioBlob);
        
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setStatusText("RECORDING...");
    } catch (e) {
      console.error("Microphone access denied or error:", e);
      setStatusText("MIC ACCESS DENIED");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stop();
    }
  };

  const processAudio = async (blob: Blob) => {
    setIsLoading(true);
    try {
      const formData = new FormData();
      formData.append("audio", blob, "recording.webm");

      const res = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });
      
      const data = await res.json();
      
      if (data.error) {
         throw new Error(data.error);
      }
      
      if (data.text) {
        setStatusText("AUDIO TRANSCRIBED");
        await handleSendText(data.text);
      } else {
        setStatusText("NO SPEECH DETECTED");
        setIsLoading(false);
      }
    } catch (e: any) {
      console.error(e);
      setStatusText("TRANSCRIBE ERROR: " + e.message);
      setIsLoading(false);
    }
  };

  return (
    <div className="w-screen h-screen bg-[#0A0B0D] text-slate-200 font-sans overflow-hidden flex flex-col">
      {/* Top Navigation */}
      <header className="h-16 border-b border-white/5 flex flex-shrink-0 items-center justify-between px-4 md:px-8 bg-[#0F1115]">
        <div className="flex items-center gap-4">
          <div className="w-8 h-8 bg-amber-500 rounded-sm rotate-45 flex items-center justify-center">
            <div className="-rotate-45 font-black text-black text-xs">MX</div>
          </div>
          <h1 className="text-lg font-bold tracking-tight text-white hidden sm:block">MIXOLOGY <span className="text-amber-500">AI</span></h1>
        </div>
        <div className="flex items-center gap-4 md:gap-6">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
            <span className="text-[10px] uppercase tracking-widest font-semibold opacity-60 hidden md:block">ASSEMBLY AI READY</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
            <span className="text-[10px] uppercase tracking-widest font-semibold opacity-60 hidden md:block">GROQ LPU ACTIVE</span>
          </div>
          <button 
            onClick={() => setIsAudioMuted(!isAudioMuted)}
            className="p-2 ml-auto rounded hover:text-white transition-colors opacity-60 hover:opacity-100"
          >
            {isAudioMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      {/* Main Interface Grid */}
      <main className="flex-1 flex flex-col md:grid md:grid-cols-12 gap-px bg-white/5 overflow-hidden">
        
        {/* Left Pane: Conversation / Chat */}
        <section className="col-span-7 bg-[#0A0B0D] flex flex-col p-0 md:p-4 lg:p-8 order-2 md:order-1 h-full min-h-0">
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            {messages.length === 0 && !isLoading && (
               <div className="flex flex-col gap-2 opacity-50 p-4">
                 <span className="text-[10px] text-amber-500 font-bold uppercase tracking-[0.2em]">The Alchemist</span>
                 <p className="text-2xl font-light leading-tight text-white">
                   "Awaiting your orders."
                 </p>
               </div>
            )}
            
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] p-4 ${
                  msg.role === 'user' 
                  ? 'bg-amber-500 text-black rounded relative' 
                  : 'bg-white/5 border border-white/5 rounded text-white'
                }`}>
                  <div className={`text-[10px] uppercase font-bold tracking-widest mb-2 ${msg.role === 'user' ? 'text-black/60' : 'text-amber-500/80'}`}>
                      {msg.role === 'user' ? 'You' : 'BRIX-7'}
                  </div>
                  <div className="text-sm md:text-base font-medium leading-relaxed">
                      {msg.role === 'assistant' ? 
                         <span dangerouslySetInnerHTML={{ __html: msg.content.replace(/(smoky|sophisticated)/gi, '<span class="italic font-serif text-amber-200">$&</span>') }} />
                         : msg.content}
                  </div>
                </div>
              </div>
            ))}
            
            {isLoading && (
              <div className="flex justify-start">
                  <div className="max-w-[85%] p-4 bg-white/5 border border-white/5 rounded flex items-center space-x-3">
                      <svg className="w-5 h-5 text-amber-500 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                      <span className="font-mono text-xs uppercase text-white/50 tracking-widest">Mixing response...</span>
                  </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Action Bar */}
          <div className="p-4 bg-[#0F1115] md:bg-transparent md:border-none border-t border-white/5 flex items-center space-x-4 flex-shrink-0">
              <button 
                onMouseDown={startRecording}
                onMouseUp={stopRecording}
                onMouseLeave={stopRecording}
                onTouchStart={startRecording}
                onTouchEnd={stopRecording}
                className={`w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-200 ${
                  isRecording 
                  ? 'bg-amber-500 text-black scale-110' 
                  : 'bg-white/5 text-amber-500 border border-white/10 hover:bg-white/10'
                }`}
                title="Hold to speak"
              >
                  {isRecording ? <Loader2 size={24} className="animate-spin" /> : <Mic size={24} />}
              </button>

              <div className="flex-1 relative">
                  <input 
                    type="text" 
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSendText()}
                    placeholder={statusText.includes("API CONNECTION OFFLINE") ? "SYSTEM OFFLINE" : "Type your order here..."}
                    disabled={isLoading || isRecording || statusText.includes("API CONNECTION OFFLINE")}
                    className="w-full bg-white/5 border border-white/5 rounded-full py-4 pl-6 pr-14 text-white placeholder-white/30 focus:outline-none focus:border-amber-500/50 transition-colors font-medium disabled:opacity-50"
                  />
                  <button 
                    onClick={() => handleSendText()}
                    disabled={!input.trim() || isLoading || isRecording}
                    className="absolute right-2 top-2 bottom-2 w-10 flex items-center justify-center text-amber-500 rounded-full hover:bg-white/10 transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                      <Send size={18} />
                  </button>
              </div>
          </div>
        </section>

        {/* Right Pane: Avatar & Status */}
        <section className="col-span-5 bg-[#0F1115] flex flex-col p-4 md:p-8 order-1 md:order-2 border-l border-white/5 h-[35vh] md:h-full relative overflow-y-auto">
          
          <div className="absolute top-4 left-6 flex items-center space-x-2 text-[10px] font-mono text-white/50 tracking-widest uppercase">
            <div className="w-1.5 h-1.5 rounded-full animate-pulse bg-emerald-500" />
            <span>{statusText}</span>
          </div>
          
          <div className="flex-1 flex flex-col items-center justify-center pt-8">
            <div className="aspect-square w-full max-w-[280px] bg-gradient-to-br from-amber-500/10 to-transparent border border-white/5 rounded-2xl flex items-center justify-center relative overflow-hidden mb-8">
                <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-amber-500 via-transparent to-transparent"></div>
                {/* Geometric BRIX-7 Representation instead of normal avatar */}
                <div className={`w-32 h-48 border-x-4 border-b-4 ${isLoading ? 'border-amber-500/80 animate-pulse' : 'border-white/20'} rounded-b-xl relative flex flex-col items-center justify-center`}>
                    <div className="absolute bottom-0 left-0 right-0 h-3/4 bg-amber-500/30 blur-sm transition-all duration-700"></div>
                    <div className="absolute bottom-4 left-4 w-4 h-4 bg-white/40 rounded-full blur-[2px]"></div>
                    {isLoading ? <Loader2 size={48} className="text-amber-500 animate-spin relative z-10" /> : <Martini size={48} className="text-amber-500 relative z-10" />}
                </div>
            </div>

            <div className="w-full space-y-6">
                <div className="flex justify-between items-end border-b border-white/10 pb-2">
                  <h2 className="text-2xl font-bold uppercase tracking-widest text-white">BRIX-7</h2>
                  <span className="text-amber-500 font-mono text-sm uppercase">AI Mixologist</span>
                </div>

                <div className="grid grid-cols-2 gap-4 hidden md:grid">
                  <div className="p-3 bg-white/5 rounded">
                    <div className="text-[10px] opacity-40 uppercase mb-1">State</div>
                    <div className="text-sm font-semibold text-white">{isLoading ? 'Processing' : 'Awaiting Input'}</div>
                  </div>
                  <div className="p-3 bg-white/5 rounded">
                    <div className="text-[10px] opacity-40 uppercase mb-1">Mode</div>
                    <div className="text-sm font-semibold text-white">Interactive</div>
                  </div>
                  <div className="p-3 bg-white/5 rounded">
                    <div className="text-[10px] opacity-40 uppercase mb-1">Engine</div>
                    <div className="text-sm font-semibold text-white">Groq Llama 3</div>
                  </div>
                  <div className="p-3 bg-white/5 rounded">
                    <div className="text-[10px] opacity-40 uppercase mb-1">Audio</div>
                    <div className="text-sm font-semibold text-white">AssemblyAI</div>
                  </div>
                </div>
            </div>
          </div>
        </section>

      </main>
      
      {/* Footer Controls */}
      <footer className="h-16 bg-[#0A0B0D] border-t border-white/5 px-8 hidden md:flex items-center justify-between flex-shrink-0">
        <div className="flex gap-8 text-[10px] font-bold tracking-[0.2em] opacity-40">
          <button className="hover:text-white uppercase transition-colors">Recipes</button>
          <button className="hover:text-white uppercase transition-colors">Inventory</button>
          <button className="hover:text-white uppercase transition-colors">Settings</button>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-[10px] font-mono opacity-30">AUTO-MIX MODE: ENABLED</span>
          <div className="w-12 h-6 bg-amber-500/20 rounded-full p-1 relative">
            <div className="w-4 h-4 bg-amber-500 rounded-full absolute right-1"></div>
          </div>
        </div>
      </footer>
    </div>
  );
}
