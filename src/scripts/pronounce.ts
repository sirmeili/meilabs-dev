// Pronunciation: the browser says "my labs".
export function setUpPronounceButton(): void {
  const pronounceBtn = document.getElementById('pronounceBtn');
  if (!pronounceBtn) return;
  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  let warmedUp = false;

  function pickVoice() {
    const voices = synth!.getVoices();
    return voices.find((v) => /^en[-_]US/i.test(v.lang) && v.localService)
      || voices.find((v) => /^en/i.test(v.lang))
      || null;
  }

  // Voices load asynchronously; ask for them early so the first click has one ready
  if (synth) {
    synth.getVoices();
    synth.addEventListener('voiceschanged', () => synth.getVoices());
  }

  pronounceBtn.addEventListener('click', () => {
    const stop = () => pronounceBtn.classList.remove('speaking');
    pronounceBtn.classList.add('speaking');
    if (!synth) { setTimeout(stop, 700); return; }
    synth.cancel();

    const voice = pickVoice();
    const say = (text: string, volume: number) => {
      const u = new SpeechSynthesisUtterance(text);
      if (voice) u.voice = voice;
      u.lang = voice ? voice.lang : 'en-US';
      u.rate = 0.9;
      u.volume = volume;
      return u;
    };

    // The speech engine clips the start of its very first phrase while the audio
    // wakes up, which swallowed "my". Lead with a silent phrase the first time.
    if (!warmedUp) {
      synth.speak(say('my', 0));
      warmedUp = true;
    }
    const u = say('my labs', 1);
    u.onend = stop;
    u.onerror = stop;
    synth.speak(u);
    setTimeout(stop, 4000); // safety net if onend never fires
  });
}
