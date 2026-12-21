import { motion } from 'framer-motion'

export const RESPONSIBILITIES = {
  we: [
    ['Correct arithmetic', 'Every figure (sales, credits, returned EMIs, filing delays) is calculated by code from the data we receive. The AI never does the maths.'],
    ['Showing the working', 'Each signal points to the evidence behind it. Missing data is shown as missing. Nothing is guessed to fill a gap.'],
    ['Staying in its lane', 'LoanGuard assesses and explains. It never contacts a borrower, never changes a loan, and never tells anyone what action to take.'],
    ['Keeping NBFCs apart', 'One NBFC never sees another’s borrowers, assessments, decisions or users. LoanGuard’s own administrators, who approve companies, cannot open borrower data.'],
    ['Controlled access', 'Only approved companies get in. Inside a company, each person signs in as themselves and has a role (admin, analyst or auditor). Access ends the moment the company removes someone.'],
    ['An honest record', 'Every decision is saved with the officer’s name, role and time, and cannot be edited afterwards.'],
    ['Using data only for the NBFC', 'Data is used only to produce that NBFC’s monitoring results. It is not sold, shared with other customers, or used for anything else.'],
    ['Being clear about its limits', 'Results say whether they came from the AI or from simple rules, whether the data is sample data, and when a borrower has too little history.'],
  ],
  not: [
    ['Whether the data is right', 'We work with what we are given: GST returns, bank statements and credit reports from the NBFC, the borrower, the Account Aggregator or the credit bureau. If the data is wrong or incomplete, the assessment will be too.'],
    ['The lending decision', 'Whether to watch, call, escalate or change a loan is decided and carried out by the NBFC’s officers, not by LoanGuard.'],
    ['Predicting default', 'An assessment is an early warning about how worrying a picture looks. It is not a forecast, a guarantee, or a credit rating. It can raise false alarms and it can miss real problems.'],
    ['AI mistakes', 'The AI can misjudge a case or word something badly. Our checks catch invented numbers and unsupported claims, but they cannot catch every error. Officers should always look at the evidence.'],
    ['Borrower consent and legal basis', 'Getting the borrower’s consent (for example through the Account Aggregator), and having the right to share the data with us, is the NBFC’s duty as the party responsible for that data.'],
    ['Regulatory reporting', 'Asset classification, NPA or SMA reporting, credit-bureau reporting and any filings with the RBI remain with the NBFC.'],
    ['Outside services', 'Delays or errors from the Account Aggregator, the GST network, credit bureaus, Google sign-in or the AI provider are outside our control.'],
    ['Availability in this prototype', 'This is a student prototype. There is no uptime promise and no support agreement.'],
  ],
  nbfc: [
    'Appoint its admin, decide who gets access and with which role, and remove people who leave.',
    'Obtain valid borrower consent that covers monitoring, and keep the contract with us in place.',
    'Check the evidence and make every credit decision itself.',
    'Keep its own sign-in accounts and devices secure.',
  ],
}

export default function Responsibilities({ authed }) {
  return (
    <div className="resp">
      <header className="access__top"><a className="brand" href="./index.html"><span className="brand__mark">L</span>LoanGuard</a><a href={authed ? '#/borrowers' : '#/signin'}>← Back</a></header>
      <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <div className="pagehead"><div><h1>What LoanGuard is, and isn’t, responsible for</h1>
          <p className="muted">LoanGuard is an early-warning tool for NBFC credit teams. It runs <b>after</b> a loan is given, helps officers see which borrowers need attention first, and always leaves the decision to a person.</p></div></div>
        <div className="grid2">
          <div className="ap-card resp__card resp__card--yes"><h2>We are responsible for</h2><ul className="resp__list">{RESPONSIBILITIES.we.map(([t, d]) => <li key={t}><b>{t}.</b> {d}</li>)}</ul></div>
          <div className="ap-card resp__card resp__card--no"><h2>We are not responsible for</h2><ul className="resp__list">{RESPONSIBILITIES.not.map(([t, d]) => <li key={t}><b>{t}.</b> {d}</li>)}</ul></div>
        </div>
        <div className="ap-card" style={{ marginTop: 18 }}>
          <h2>The NBFC is responsible for</h2>
          <ul className="resp__list">{RESPONSIBILITIES.nbfc.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div className="note" style={{ marginTop: 18 }}>
          <b>About this prototype.</b> This version was built by Team 13 as a project. It runs on <b>sample data only</b>, not real borrowers. It is not legal advice. Before real use, an NBFC would need a signed service and data processing agreement, borrower consent that covers monitoring, data stored and processed in India, a security review, and legal review.
        </div>
      </motion.div>
    </div>
  )
}
