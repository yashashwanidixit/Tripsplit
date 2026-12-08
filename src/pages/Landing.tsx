import { Link } from 'react-router-dom'
import {
  ArrowRight, Bus, Car, Check, ChevronDown, Map as MapIcon, PieChart, Receipt, Route as RouteIcon, Scale,
  Smartphone, TrainFront, UserPlus, Users, type LucideIcon,
} from 'lucide-react'
import { Logo } from '../components/ui'
import '../landing.css'

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: RouteIcon, title: 'Multi-stop routes', body: 'Add, edit, reorder and insert stops anywhere on the route. Pick a travel mode for every leg: car, bus, train, flight, bike or walking.' },
  { icon: Users, title: 'Fair for late joiners', body: 'People who join on Day 4 are not charged for Day 1 and 2. People who leave early stop being charged after they go.' },
  { icon: Scale, title: 'Fewest payments', body: 'Debts are simplified, so a group of friends settles with the smallest possible number of transfers. Circular debts cancel out.' },
  { icon: Receipt, title: 'Quick expense entry', body: 'Add an expense in a few taps. Split equally or enter exact amounts. Rounding always adds up to the exact total.' },
  { icon: PieChart, title: 'Clear trip analysis', body: 'Total cost, spend per person, category and day-wise charts, and who paid compared with who consumed.' },
  { icon: Smartphone, title: 'Built for phones', body: 'Everyone sees the same trip live. Install it to your home screen and use it like an app, no store needed.' },
]

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: MapIcon, title: 'Create the trip', body: 'Name it, set the dates and the currency. You become the trip admin.' },
  { icon: UserPlus, title: 'Invite your group', body: 'Share a link or a 6-character code. People can join at any point, and their join time is recorded.' },
  { icon: RouteIcon, title: 'Plan and spend', body: 'Build the route together and log expenses as the trip happens. Balances update live.' },
  { icon: Scale, title: 'Close and settle', body: 'The admin closes the trip. Trip Split shows the analysis and exactly who pays whom.' },
]

const FAQ: { q: string; a: string }[] = [
  { q: 'Is Trip Split free?', a: 'Yes. You can create trips, invite people, track expenses and settle up without paying.' },
  { q: 'Do my friends need an account?', a: 'They can sign in with Google or email, or continue as a guest. A guest account lives in one browser, and they can link a real account later from their profile without losing their trips.' },
  { q: 'How does a late joiner get charged?', a: 'Eligibility is by day. Someone who joins on Day 4 is pre-selected only for expenses dated Day 4 or later. The trip admin can explicitly include them in an earlier expense. The same rule applies in reverse for people who leave early.' },
  { q: 'What happens when an amount does not divide evenly?', a: 'Money is stored in whole paise or cents. Any leftover units are given one each to different people, so the shares always add up exactly to the total.' },
  { q: 'Can I use more than one currency?', a: 'Each trip has one base currency, chosen when you create it. There is no currency conversion yet.' },
  { q: 'Does Trip Split move money?', a: 'No. It works out who should pay whom, using the fewest payments. You pay each other with your usual payment app.' },
  { q: 'Does it work offline?', a: 'Once installed, the app opens without a connection. Adding expenses and seeing other people\'s changes needs an internet connection.' },
]

function HeroPreview() {
  const stops: { name: string; mode?: LucideIcon }[] = [
    { name: 'Delhi', mode: TrainFront }, { name: 'Jaipur', mode: Car }, { name: 'Ajmer', mode: Car },
    { name: 'Pushkar', mode: Bus }, { name: 'Udaipur' },
  ]
  return (
    <div className="lp-preview" aria-label="Example of a Trip Split trip">
      <div className="lp-preview-card">
        <div className="row between">
          <div>
            <strong>Rajasthan Trip</strong>
            <div className="muted small">Sample trip, 4 people</div>
          </div>
          <span className="chip good"><span className="dot-live" /> Open</span>
        </div>

        <div className="lp-route" aria-label="Route">
          {stops.map((s, i) => (
            <span key={s.name} className="lp-route-item">
              <span className="lp-stop"><span className="lp-stop-n">{i + 1}</span>{s.name}</span>
              {s.mode && <s.mode size={15} className="lp-mode" aria-hidden />}
            </span>
          ))}
        </div>

        <div className="lp-block">
          <div className="section-title">Settlement plan</div>
          {[['Riya', '2,946.09'], ['Karan', '2,879.08'], ['Neha', '2,045.75']].map(([n, a]) => (
            <div key={n} className="lp-pay"><span><strong>{n}</strong> pays <strong>Aman</strong></span><strong className="mono">₹{a}</strong></div>
          ))}
          <div className="muted small" style={{ marginTop: 8 }}>3 payments, the minimum possible</div>
        </div>
      </div>

      <div className="lp-float">
        <div className="lp-float-ic"><Check size={16} aria-hidden /></div>
        <div>
          <strong>Neha joined on Day 4</strong>
          <div className="muted small">Not charged for the Jaipur hotel</div>
        </div>
      </div>
    </div>
  )
}

export default function Landing() {
  return (
    <div className="lp">
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-in">
          <Link to="/" aria-label="Trip Split home" style={{ textDecoration: 'none' }}><Logo /></Link>
          <nav className="lp-links" aria-label="Page sections">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <span className="grow" />
          <Link className="btn ghost sm" to="/login">Sign in</Link>
          <Link className="btn sm" to="/demo">Try the demo</Link>
        </div>
      </header>

      <main id="main">
        <section className="lp-hero">
          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <span className="lp-eyebrow">Group trips, sorted</span>
              <h1 className="lp-h1">Plan the route together.<br /><span>Settle up fairly.</span></h1>
              <p className="lp-lead">
                Trip Split keeps your group's multi-stop route and shared expenses in one place. Late joiners only pay for
                what they were part of, and the final settlement uses the fewest payments.
              </p>
              <div className="lp-cta">
                <Link className="btn lg" to="/demo">Try the live demo <ArrowRight size={18} aria-hidden /></Link>
                <Link className="btn ghost lg" to="/login?mode=up">Create a free account</Link>
              </div>
              <ul className="lp-ticks">
                <li><Check size={15} aria-hidden /> Free to use</li>
                <li><Check size={15} aria-hidden /> Works on any phone</li>
                <li><Check size={15} aria-hidden /> Live for the whole group</li>
              </ul>
            </div>
            <HeroPreview />
          </div>
        </section>

        <section id="features" className="lp-section">
          <div className="lp-wrap">
            <div className="lp-head">
              <span className="lp-eyebrow">Features</span>
              <h2 className="lp-h2">Everything a group trip needs</h2>
              <p className="lp-sub">From the first plan to the last payment, in one shared place.</p>
            </div>
            <div className="lp-grid3">
              {FEATURES.map((f) => (
                <article key={f.title} className="lp-feature">
                  <div className="lp-ic"><f.icon size={20} strokeWidth={1.9} aria-hidden /></div>
                  <h3>{f.title}</h3>
                  <p className="muted">{f.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section lp-alt">
          <div className="lp-wrap lp-split">
            <div className="lp-split-copy">
              <span className="lp-eyebrow">Late joiners and early leavers</span>
              <h2 className="lp-h2">Nobody pays for a trip they weren't on</h2>
              <p className="lp-sub">
                Each person's join and leave time is recorded. When you add an expense, only the people who were
                there on that day are selected. Admins can still include someone explicitly.
              </p>
            </div>
            <div className="lp-demo">
              <div className="lp-demo-row">
                <div className="row between"><strong>Jaipur hotel</strong><span className="mono">₹9,000</span></div>
                <div className="muted small">Day 1, equal split</div>
                <div className="lp-chips">
                  <span className="lp-pill">Aman ₹3,000</span>
                  <span className="lp-pill">Riya ₹3,000</span>
                  <span className="lp-pill">Karan ₹3,000</span>
                  <span className="lp-pill off">Neha: joined Day 4</span>
                </div>
              </div>
              <div className="lp-demo-row">
                <div className="row between"><strong>Scooter rental</strong><span className="mono">₹1,200</span></div>
                <div className="muted small">Day 4, equal split</div>
                <div className="lp-chips">
                  <span className="lp-pill">Aman ₹300</span>
                  <span className="lp-pill">Riya ₹300</span>
                  <span className="lp-pill">Karan ₹300</span>
                  <span className="lp-pill">Neha ₹300</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-wrap lp-split lp-rev">
            <div className="lp-split-copy">
              <span className="lp-eyebrow">Debt simplification</span>
              <h2 className="lp-h2">Fewer payments, not more</h2>
              <p className="lp-sub">
                When people owe each other in a circle, the debts cancel. Trip Split finds the smallest set of
                transfers that settles everyone exactly, so the group makes fewer payments at the end.
              </p>
            </div>
            <div className="lp-demo">
              <div className="lp-demo-row">
                <div className="section-title">Who owes whom</div>
                <div className="lp-debts">
                  <div><span><strong>Aman</strong> owes <strong>Riya</strong></span><span className="mono">₹500</span></div>
                  <div><span><strong>Riya</strong> owes <strong>Karan</strong></span><span className="mono">₹500</span></div>
                  <div><span><strong>Karan</strong> owes <strong>Aman</strong></span><span className="mono">₹500</span></div>
                </div>
              </div>
              <div className="lp-demo-row lp-result">
                <Check size={18} aria-hidden />
                <div><strong>No payments needed.</strong> <span className="muted">The circle cancels out.</span></div>
              </div>
            </div>
          </div>
        </section>

        <section id="how" className="lp-section lp-alt">
          <div className="lp-wrap">
            <div className="lp-head">
              <span className="lp-eyebrow">How it works</span>
              <h2 className="lp-h2">From plan to settled in four steps</h2>
            </div>
            <ol className="lp-steps">
              {STEPS.map((s, i) => (
                <li key={s.title} className="lp-step">
                  <div className="lp-step-n">{i + 1}</div>
                  <div className="lp-ic"><s.icon size={20} strokeWidth={1.9} aria-hidden /></div>
                  <h3>{s.title}</h3>
                  <p className="muted">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="faq" className="lp-section">
          <div className="lp-wrap lp-faq">
            <div className="lp-head">
              <span className="lp-eyebrow">FAQ</span>
              <h2 className="lp-h2">Questions, answered</h2>
            </div>
            <div className="lp-faq-list">
              {FAQ.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}<ChevronDown size={18} aria-hidden /></summary>
                  <p className="muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-final">
          <div className="lp-wrap">
            <h2>Ready for your next trip?</h2>
            <p>Create a trip, invite your group, and stop doing the maths at the end.</p>
            <div className="lp-cta" style={{ justifyContent: 'center' }}>
              <Link className="btn lg lp-btn-light" to="/demo">Try the live demo <ArrowRight size={18} aria-hidden /></Link>
              <Link className="btn lg lp-btn-outline" to="/login?mode=up">Create a free account</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap row between wrap">
          <Logo size={16} />
          <nav className="row wrap" style={{ gap: 18 }} aria-label="Footer">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
            <Link to="/login">Sign in</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
