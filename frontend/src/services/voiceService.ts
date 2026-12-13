// Browser Web Speech API wrappers

// Extend window interface for webkitSpeechRecognition
declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

export interface VoiceRecognitionOptions {
  onResult: (transcript: string, isFinal: boolean) => void;
  onError: (error: string) => void;
  onEnd: () => void;
  onStart?: () => void;
}

function recognitionErrorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "permission-denied":
    case "service-not-allowed":
      return "Microphone or speech recognition access was blocked. Allow microphone access for this site in your browser settings, then reload. You can also type your command.";
    case "audio-capture":
      return "No microphone was found. Connect or enable a microphone, then try again. You can also type your command.";
    case "no-speech":
      return "No speech was detected. Check that your microphone is working and try again.";
    case "network":
      return "Your browser's speech-recognition service could not connect. This is separate from the StudyMate backend. Check your internet connection, try Chrome or Edge, and use the text box in the meantime.";
    case "language-not-supported":
      return "Speech recognition does not support the selected language in this browser.";
    case "aborted":
      return "Speech recognition was stopped. Tap the microphone to try again.";
    default:
      return "Speech recognition is unavailable right now. You can still use the text box to send commands.";
  }
}

export class VoiceService {
  private recognition: any = null;
  private isListening = false;
  private isMuted = false;

  constructor() {
    this.initSpeechRecognition();
  }

  public isSpeechSupported(): boolean {
    return typeof window !== "undefined" &&
      !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  public isSynthesisSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  private initSpeechRecognition() {
    if (typeof window === "undefined") return;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        this.recognition = new SpeechRec();
        this.recognition.continuous = false;
        this.recognition.interimResults = true;
        this.recognition.lang = "en-US";
      } catch (e) {
        console.warn("Speech recognition initialization failed:", e);
      }
    }
  }

  public startListening(options: VoiceRecognitionOptions): boolean {
    if (!this.isSpeechSupported()) {
      options.onError("Speech recognition is not supported in this browser. Try the latest Chrome or Edge, or type your command.");
      return false;
    }

    if (this.isListening) {
      this.stopListening();
    }

    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      this.recognition = new SpeechRec();
      this.recognition.continuous = false;
      this.recognition.interimResults = true;
      this.recognition.lang = "en-US";

      this.recognition.onstart = () => {
        this.isListening = true;
        if (options.onStart) options.onStart();
      };

      this.recognition.onresult = (event: any) => {
        let interim = "";
        let final = "";

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            final += transcript;
          } else {
            interim += transcript;
          }
        }

        const currentText = final || interim;
        if (currentText) options.onResult(currentText, !!final);
      };

      this.recognition.onerror = (event: any) => {
        this.isListening = false;
        options.onError(recognitionErrorMessage(String(event.error || "")));
      };

      this.recognition.onend = () => {
        this.isListening = false;
        options.onEnd();
      };

      this.recognition.start();
      return true;
    } catch (err: any) {
      this.isListening = false;
      options.onError(err?.name === "NotAllowedError"
        ? recognitionErrorMessage("not-allowed")
        : err?.message || "Could not start speech recognition. Try again or type your command.");
      return false;
    }
  }

  public stopListening() {
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.isListening = false;
    }
  }

  public getListeningState(): boolean {
    return this.isListening;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted && typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public speak(text: string, onEnd?: () => void) {
    if (this.isMuted || !this.isSynthesisSupported()) {
      if (onEnd) onEnd();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      // Clean markdown symbols or asterisks before speaking
      const cleanText = text.replace(/[*_#`[\\]()]/g, "").trim();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.lang = "en-US";

      // Select natural voice if available
      const voices = window.speechSynthesis.getVoices();
      const femaleOrAlexaLikeVoice = voices.find(
        (v) => (v.name.includes("Google") || v.name.includes("Natural") || v.name.includes("Zira") || v.name.includes("Samantha")) && v.lang.startsWith("en")
      ) || voices.find((v) => v.lang.startsWith("en"));

      if (femaleOrAlexaLikeVoice) {
        utterance.voice = femaleOrAlexaLikeVoice;
      }

      utterance.onend = () => {
        if (onEnd) onEnd();
      };

      utterance.onerror = () => {
        if (onEnd) onEnd();
      };

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn("Speech synthesis error:", e);
      if (onEnd) onEnd();
    }
  }

  public stopSpeaking() {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }
}

export const voiceService = new VoiceService();
