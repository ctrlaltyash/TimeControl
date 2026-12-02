import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { ArrowLeft, BookOpenText, Expand, HelpCircle, Moon, Volume2, VolumeX, X } from 'lucide-react'
import MathField from './MathField'

type CountdownRecord = {
  eventName: string
  targetAt: number
  timeFormat: '12' | '24'
  lightMode: boolean
}

type TimeParts = {
  days: number
  hours: number
  minutes: number
  seconds: number
}

const STORAGE_KEY = 'time-control-v1'
const LEGACY_STORAGE_KEY = 'orbital-countdown-v1'
const DEFAULT_DATE = '2028-04-04'

function readSavedCountdown(): CountdownRecord | null {
  try {
    const current = localStorage.getItem(STORAGE_KEY)
    const legacy = current ? null : localStorage.getItem(LEGACY_STORAGE_KEY)
    const raw = current ?? legacy
    if (!raw) return null
    const saved = JSON.parse(raw) as CountdownRecord
    if (typeof saved.eventName !== 'string' || !Number.isFinite(saved.targetAt)) return null
    if (legacy) {
      localStorage.setItem(STORAGE_KEY, legacy)
      localStorage.removeItem(LEGACY_STORAGE_KEY)
    }
    return saved
  } catch {
    return null
  }
}

function formatTime(date: Date, format: '12' | '24') {
  const hour = date.getHours()
  return {
    hour: format === '24' ? hour : String(hour % 12 || 12),
    period: hour >= 12 ? 'PM' : 'AM',
    minute: String(date.getMinutes()).padStart(2, '0'),
    second: String(date.getSeconds()).padStart(2, '0'),
  }
}

function getTimeParts(targetAt: number, now: number): TimeParts {
  const remaining = Math.max(0, Math.floor((targetAt - now) / 1000))
  return {
    days: Math.floor(remaining / 86400),
    hours: Math.floor((remaining % 86400) / 3600),
    minutes: Math.floor((remaining % 3600) / 60),
    seconds: remaining % 60,
  }
}

function NumberDisplay({ value, label }: { value: number; label: string }) {
  const display = String(value).padStart(2, '0')
  return (
    <div className="time-unit" aria-label={`${value} ${label.toLowerCase()}`}>
      <div className="number-window">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            className="time-number"
            key={display}
            initial={{ opacity: 0, y: 12, filter: 'blur(8px)', scale: 0.985 }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)', scale: 1 }}
            exit={{ opacity: 0, y: -9, filter: 'blur(7px)', scale: 1.015 }}
            transition={{ duration: 0.42, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {display}
          </motion.span>
        </AnimatePresence>
      </div>
      <span className="time-label">{label}</span>
    </div>
  )
}

function Atmosphere({ completed }: { completed: boolean }) {
  return <MathField completed={completed} />
}

function App() {
  const saved = useRef(readSavedCountdown())
  const [active, setActive] = useState(Boolean(saved.current))
  const [showFieldNotes, setShowFieldNotes] = useState(false)
  const [eventName, setEventName] = useState(saved.current?.eventName ?? 'JEE 2028')
  const [date, setDate] = useState(() => {
    if (!saved.current) return DEFAULT_DATE
    const stored = new Date(saved.current.targetAt)
    return `${stored.getFullYear()}-${String(stored.getMonth() + 1).padStart(2, '0')}-${String(stored.getDate()).padStart(2, '0')}`
  })
  const [timeFormat, setTimeFormat] = useState<'12' | '24'>(saved.current?.timeFormat ?? '24')
  const [lightMode, setLightMode] = useState(saved.current?.lightMode ?? false)
  const [hour, setHour] = useState(() => saved.current ? new Date(saved.current.targetAt).getHours() : 9)
  const [minute, setMinute] = useState(() => saved.current ? new Date(saved.current.targetAt).getMinutes() : 0)
  const [second, setSecond] = useState(() => saved.current ? new Date(saved.current.targetAt).getSeconds() : 0)
  const [now, setNow] = useState(() => Date.now())
  const [targetAt, setTargetAt] = useState(saved.current?.targetAt ?? 0)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [error, setError] = useState('')
  const soundContext = useRef<AudioContext | null>(null)

  const completed = active && targetAt > 0 && now >= targetAt
  const countdown = active && !completed ? getTimeParts(targetAt, now) : null

  useEffect(() => {
    if (!active || completed) return
    let timer = 0
    const tick = () => {
      setNow(Date.now())
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000))
    }
    timer = window.setTimeout(tick, 1000 - (Date.now() % 1000))
    return () => window.clearTimeout(timer)
  }, [active, completed])

  useEffect(() => {
    if (!active || completed || !soundEnabled) return
    const AudioContextConstructor = window.AudioContext
    if (!AudioContextConstructor) return
    const audio = soundContext.current ?? new AudioContextConstructor()
    soundContext.current = audio
    void audio.resume()
    const tick = () => {
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = 1120
      gain.gain.setValueAtTime(0.0001, audio.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.012, audio.currentTime + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.085)
      oscillator.connect(gain)
      gain.connect(audio.destination)
      oscillator.start()
      oscillator.stop(audio.currentTime + 0.09)
    }
    const delay = 1000 - (Date.now() % 1000)
    let interval: number | undefined
    const startTimer = window.setTimeout(() => {
      tick()
      interval = window.setInterval(tick, 1000)
    }, delay)
    return () => {
      window.clearTimeout(startTimer)
      if (interval !== undefined) window.clearInterval(interval)
    }
  }, [active, completed, soundEnabled])

  useEffect(() => {
    if (!completed || !soundEnabled) return
    const AudioContextConstructor = window.AudioContext
    if (!AudioContextConstructor) return
    const audio = soundContext.current ?? new AudioContextConstructor()
    soundContext.current = audio
    void audio.resume()
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(82, audio.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(38, audio.currentTime + 1.8)
    gain.gain.setValueAtTime(0.0001, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.045, audio.currentTime + 0.035)
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 2.2)
    oscillator.connect(gain)
    gain.connect(audio.destination)
    oscillator.start()
    oscillator.stop(audio.currentTime + 2.25)
  }, [completed, soundEnabled])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return
      if (event.key.toLowerCase() === 'f') void toggleFullscreen()
      if (event.key.toLowerCase() === 'e') setActive((current) => !current)
      if (event.key.toLowerCase() === 'm') setSoundEnabled((current) => !current)
      if (event.key.toLowerCase() === 's') setLightMode((current) => !current)
      if (event.key === '?' || (event.shiftKey && event.key === '/')) setHelpOpen((current) => !current)
      if (event.key === 'Escape') setHelpOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const onFullscreenChange = () => {
      document.documentElement.classList.toggle('is-fullscreen', Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setError('Fullscreen is unavailable in this browser.')
    }
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const x = (event.clientX / window.innerWidth - 0.5) * 2
    const y = (event.clientY / window.innerHeight - 0.5) * 2
    document.documentElement.style.setProperty('--pointer-x', `${x.toFixed(3)}`)
    document.documentElement.style.setProperty('--pointer-y', `${y.toFixed(3)}`)
  }

  function beginCountdown(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = new Date(`${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`).getTime()
    if (!eventName.trim()) {
      setError('Give this moment a name first.')
      return
    }
    if (!Number.isFinite(target)) {
      setError('Choose a valid date and time.')
      return
    }
    const record = { eventName: eventName.trim(), targetAt: target, timeFormat, lightMode }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record))
    localStorage.removeItem(LEGACY_STORAGE_KEY)
    saved.current = record
    setTargetAt(target)
    setNow(Date.now())
    setEventName(record.eventName)
    setError('')
    setActive(true)
  }

  function returnToSetup() {
    setActive(false)
    setError('')
  }

  function toggleTheme() {
    setLightMode((current) => {
      const next = !current
      if (saved.current) {
        const updated = { ...saved.current, lightMode: next }
        saved.current = updated
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
      }
      return next
    })
  }

  const timeFields = formatTime(new Date(2000, 0, 1, hour, minute, second), timeFormat)
  const appClass = `app-shell${lightMode ? ' theme-light' : ''}${completed ? ' event-complete' : ''}${showFieldNotes ? ' reading-notes' : ''}`

  return (
    <main className={appClass} onPointerMove={onPointerMove}>
      <Atmosphere completed={completed} />
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <div className="film-grain" aria-hidden="true" />

      <header className="topbar">
        <button className="wordmark" onClick={returnToSetup} aria-label="Return to event setup">
          <span className="wordmark-icon"><span /></span>
          <span>TimeControl<span className="wordmark-divider">/</span><span className="wordmark-sub">MOMENT IN TIME</span></span>
        </button>
        <button className="field-notes-button" onClick={() => setShowFieldNotes((current) => !current)} aria-label={showFieldNotes ? 'Return to countdown' : 'Read how the mathematical field works'}>
          {showFieldNotes ? <ArrowLeft size={14} strokeWidth={1.6} /> : <BookOpenText size={14} strokeWidth={1.6} />}
          <span>{showFieldNotes ? 'RETURN' : 'FIELD NOTES'}</span>
        </button>
        <div className="topbar-actions">
          <button className="icon-button" onClick={toggleTheme} title={lightMode ? 'Switch to dark mode (S)' : 'Switch to light mode (S)'} aria-label="Toggle color mode">
            <Moon size={16} strokeWidth={1.5} />
          </button>
          <button className="icon-button" onClick={() => setSoundEnabled((current) => !current)} title={`${soundEnabled ? 'Mute' : 'Enable'} ambient ticking (M)`} aria-label={soundEnabled ? 'Mute ticking sound' : 'Enable ticking sound'}>
            {soundEnabled ? <Volume2 size={16} strokeWidth={1.5} /> : <VolumeX size={16} strokeWidth={1.5} />}
          </button>
          <button className="icon-button" onClick={() => void toggleFullscreen()} title="Toggle fullscreen (F)" aria-label="Toggle fullscreen"><Expand size={16} strokeWidth={1.5} /></button>
          <button className="icon-button help-button" onClick={() => setHelpOpen(true)} title="Keyboard shortcuts (?)" aria-label="Show keyboard shortcuts"><HelpCircle size={16} strokeWidth={1.5} /></button>
        </div>
      </header>

      <div className="edge-coordinate coordinate-top">N 37° 14′ 06.2″ &nbsp; / &nbsp; MISSION CONTROL</div>
      <div className="edge-coordinate coordinate-bottom">SYSTEMS NOMINAL <span className="status-dot" /> LOCAL TIME</div>

      <AnimatePresence mode="wait">
        {showFieldNotes ? (
          <motion.section className="field-notes-page" key="field-notes" aria-labelledby="field-notes-title" initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }} transition={{ duration: 0.65, ease: [0.2, 0.7, 0.2, 1] }}>
            <div className="notes-heading">
              <span className="eyebrow"><span className="eyebrow-rule" /> FIELD NOTES / 01</span>
              <h1 id="field-notes-title">A field that<br /><span>answers your presence.</span></h1>
              <p>The moving lines are shaped by the density and flow equations in the paper. Your cursor adds a temporary disturbance to that same field.</p>
            </div>

            <div className="notes-equations">
              <article className="equation-note">
                <span className="note-index">01 / DIRECTION</span>
                <div className="equation-expression">∇²ϕ = 0</div>
                <p>A harmonic potential gives the field its underlying direction. In the model, its gradient guides flow toward exits, with walls and exits setting the boundary conditions.</p>
              </article>
              <article className="equation-note">
                <span className="note-index">02 / MOBILITY</span>
                <div className="equation-expression">v[ρ] = −∇ϕ (1 − ρ/ρ<sub>max</sub>)<sup>β</sup></div>
                <p>Movement slows as density rises. The field’s trajectories compress and soften near dense regions instead of treating every point as equally free-flowing.</p>
              </article>
              <article className="equation-note equation-note-wide">
                <span className="note-index">03 / EVOLUTION</span>
                <div className="equation-expression equation-long">∂<sub>t</sub>ρ + ∇·(ρv) = D∇²ρ − ∇·(ρ∇P(ρ))</div>
                <p>This is the central update: advection carries density along the flow, diffusion smooths small fluctuations, and nonlinear pressure pushes back as density approaches its critical range. The GPU field repeatedly advances a low-resolution version of this equation.</p>
              </article>
              <article className="equation-note">
                <span className="note-index">04 / PRESSURE</span>
                <div className="equation-expression">P(ρ) ∝ ρ<sup>n</sup>S(ρ)</div>
                <p>A smooth activation function keeps pressure quiet at low density, then lets it rise around the paper’s critical density. Those gradients become the brighter contour bands.</p>
              </article>
              <article className="equation-note">
                <span className="note-index">05 / THE CURSOR</span>
                <div className="equation-expression equation-cursor">∇ϕ′ = ∇ϕ + A (x − m) e<sup>−κr²</sup> / (r² + ε)</div>
                <p>The pointer is modeled as a soft, local potential source centered at <i>m</i>. Its influence falls off with distance, bends nearby velocity and density flow, then smoothly decays after the pointer leaves.</p>
              </article>
            </div>

            <div className="notes-footnote"><span className="status-dot" /> MODEL-INSPIRED VISUALIZATION <span className="note-footnote-divider">/</span> THE CURSOR FORCE IS AN INTERACTIVE EXTENSION, NOT A TERM FROM THE PAPER.</div>
            <button className="notes-return" onClick={() => setShowFieldNotes(false)}><ArrowLeft size={14} strokeWidth={1.5} /><span>RETURN TO THE COUNTDOWN</span></button>
          </motion.section>
        ) : !active ? (
          <motion.section className="setup-view" key="setup" initial={{ opacity: 0, y: 15, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -12, filter: 'blur(8px)' }} transition={{ duration: 0.75, ease: [0.2, 0.7, 0.2, 1] }}>
            <div className="setup-intro">
              <span className="eyebrow"><span className="eyebrow-rule" /> THE WAITING IS PART OF IT</span>
              <h1>Some moments<br /><span>are worth the wait.</span></h1>
              <p>Mark the moment. We’ll be here when it arrives.</p>
            </div>

            <form className="setup-panel" onSubmit={beginCountdown}>
              <div className="panel-heading">
                <div><span className="micro-label">01 / THE OCCASION</span><h2>Choose your moment</h2></div>
                <span className="panel-index">O—01</span>
              </div>

              <label className="field-label" htmlFor="event-name">EVENT NAME</label>
              <input id="event-name" className="event-input" value={eventName} onChange={(event) => setEventName(event.target.value)} maxLength={40} placeholder="A moment worth remembering" autoComplete="off" />

              <div className="field-row">
                <div className="date-field">
                  <label className="field-label" htmlFor="event-date">DATE</label>
                  <input id="event-date" className="native-input" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
                </div>
                <div className="time-field">
                  <div className="time-field-heading">
                    <label className="field-label" htmlFor="event-hour">LOCAL TIME</label>
                    <div className="format-switch" role="group" aria-label="Time format">
                      <button type="button" className={timeFormat === '12' ? 'selected' : ''} onClick={() => setTimeFormat('12')}>12H</button>
                      <button type="button" className={timeFormat === '24' ? 'selected' : ''} onClick={() => setTimeFormat('24')}>24H</button>
                    </div>
                  </div>
                  <div className="time-selects">
                    <select id="event-hour" className="native-input" value={timeFormat === '24' ? hour : Number(timeFields.hour)} onChange={(event) => {
                      const chosen = Number(event.target.value)
                      setHour(timeFormat === '24' ? chosen : (chosen % 12) + (timeFields.period === 'PM' ? 12 : 0))
                    }} aria-label="Hour">
                      {Array.from({ length: timeFormat === '24' ? 24 : 12 }, (_, index) => timeFormat === '24' ? index : index + 1).map((value) => <option key={value} value={value}>{String(value).padStart(2, '0')}</option>)}
                    </select>
                    <span className="time-colon">:</span>
                    <select className="native-input" value={minute} onChange={(event) => setMinute(Number(event.target.value))} aria-label="Minutes">
                      {Array.from({ length: 60 }, (_, index) => <option key={index} value={index}>{String(index).padStart(2, '0')}</option>)}
                    </select>
                    <span className="time-colon">:</span>
                    <select className="native-input" value={second} onChange={(event) => setSecond(Number(event.target.value))} aria-label="Seconds">
                      {Array.from({ length: 60 }, (_, index) => <option key={index} value={index}>{String(index).padStart(2, '0')}</option>)}
                    </select>
                    {timeFormat === '12' && <select className="native-input period-select" value={timeFields.period} onChange={(event) => setHour((current) => current % 12 + (event.target.value === 'PM' ? 12 : 0))} aria-label="AM or PM"><option>AM</option><option>PM</option></select>}
                  </div>
                </div>
              </div>

              <div className="panel-footer">
                <div className="local-indicator"><span className="status-dot" /> YOUR LOCAL TIMEZONE</div>
                <button className="begin-button" type="submit"><span>BEGIN COUNTDOWN</span><span className="button-arrow">↗</span></button>
              </div>
              {error && <p className="form-error" role="alert">{error}</p>}
            </form>
          </motion.section>
        ) : (
          <motion.section className={`countdown-view${completed ? ' completed' : ''}`} key="countdown" initial={{ opacity: 0, scale: 0.99, filter: 'blur(8px)' }} animate={{ opacity: completed ? 1 : 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 1.015, filter: 'blur(8px)' }} transition={{ duration: 1, ease: [0.2, 0.7, 0.2, 1] }}>
            <button className="back-button" onClick={returnToSetup}><ArrowLeft size={14} strokeWidth={1.5} /><span>EDIT MOMENT</span></button>
            <div className="countdown-overline"><span className="live-dot" /> {completed ? 'TRANSMISSION RECEIVED' : 'T-MINUS'}</div>
            <div className="countdown-stage">
              <AnimatePresence>
                {countdown && (
                <motion.div className="countdown-grid" aria-live="off" initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, filter: 'blur(12px)', scale: 0.97 }} transition={{ duration: 1.8, ease: [0.2, 0.7, 0.2, 1] }}>
                  <NumberDisplay value={countdown.days} label="DAYS" />
                  <span className="unit-separator" aria-hidden="true" />
                  <NumberDisplay value={countdown.hours} label="HOURS" />
                  <span className="unit-separator" aria-hidden="true" />
                  <NumberDisplay value={countdown.minutes} label="MINUTES" />
                  <span className="unit-separator" aria-hidden="true" />
                  <NumberDisplay value={countdown.seconds} label="SECONDS" />
                </motion.div>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {completed && <motion.div className="arrival-message" initial={{ opacity: 0, y: 16, filter: 'blur(12px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.8, duration: 2.2, ease: [0.16, 1, 0.3, 1] }}><span className="arrival-rule" /><h1>THE TIME<br />HAS COME.</h1><p>EVERYTHING LED TO THIS.</p></motion.div>}
              </AnimatePresence>
            </div>
            <div className="event-caption"><span className="caption-rule" />{eventName}<span className="caption-rule" /></div>
            <p className="target-caption">{new Date(targetAt).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
          </motion.section>
        )}
      </AnimatePresence>

      <a className="paper-citation" href="https://doi.org/10.5281/zenodo.20362060" target="_blank" rel="noreferrer">
        Kalepu, Y. (2026). A Nonlinear Degenerate Advection-Diffusion Model for Crowd Instability and Stampede Risk Prediction. doi.org/10.5281/zenodo.20362060
      </a>
      <footer className="page-footer"><span>TIME IS THE ONLY CURRENCY.</span><span>EST. IN THIS MOMENT <i>·</i> {new Date().getFullYear()}</span></footer>

      <AnimatePresence>
        {helpOpen && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setHelpOpen(false) }}>
          <motion.section className="shortcuts-panel" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title" initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }}>
            <div className="shortcuts-heading"><div><span className="micro-label">QUICK CONTROLS</span><h2 id="shortcuts-title">Keyboard shortcuts</h2></div><button className="icon-button" onClick={() => setHelpOpen(false)} aria-label="Close shortcuts"><X size={16} /></button></div>
            <div className="shortcut-row"><span>Toggle fullscreen</span><kbd>F</kbd></div>
            <div className="shortcut-row"><span>Edit this moment</span><kbd>E</kbd></div>
            <div className="shortcut-row"><span>Toggle ambient ticking</span><kbd>M</kbd></div>
            <div className="shortcut-row"><span>Switch color mode</span><kbd>S</kbd></div>
            <div className="shortcut-row"><span>Show this panel</span><kbd>?</kbd></div>
          </motion.section>
        </motion.div>}
      </AnimatePresence>
      <AnimatePresence>{error && active && <motion.div className="toast-message" role="alert" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} onAnimationComplete={() => window.setTimeout(() => setError(''), 3500)}>{error}</motion.div>}</AnimatePresence>
    </main>
  )
}

export default App