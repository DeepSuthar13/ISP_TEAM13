# Session 1 ideas

## Idea 1
- **Idea name:** Small-business loan underwriting assistant
- **Target user:** credit analyst at a bank or NBFC
- **Pain today:** reading months of GST returns, bank statements and credit reports by hand takes days per file; hidden loans and inflated turnover get missed, and ratios are miscalculated
- **What the agent does:** reads the application, GST and bank data and credit reports, checks GST sales against bank credits, finds existing EMIs, and drafts a credit note with a source for every figure and questions for the borrower
- **What a human must still decide:** approve, approve a smaller amount, ask for more documents, or decline
- **Data:** made-up loan applications, GST returns, bank statements and credit reports
- **Nobody yet does:** a credit note where every number links back to a GST return line or bank-statement entry, the ratios are calculated by code rather than the model, and specific questions for the borrower are drafted for the analyst

## Idea 2
- **Idea name:** Pre-disbursement condition checker
- **Target user:** credit-operations officer at a bank or NBFC
- **Pain today:** money is sometimes released while a sanction condition is still open (missing guarantee, expired insurance, mismatched amounts), leaving the lender with weak security; checking by hand delays disbursement
- **What the agent does:** reads the sanction letter, lists every condition, checks each one against the signed documents, and flags mismatches with the document and page
- **What a human must still decide:** release the loan, hold it until conditions are met, or escalate
- **Data:** made-up sanction letters, loan agreements, security papers, insurance policies and KYC documents
- **Nobody yet does:** reading the sanction letter, turning each condition into a checklist item, checking the scanned agreement, security and insurance documents against it with a page reference for each, and blocking release in code until a person clears every open item

## Idea 3
- **Idea name:** Loan restructuring recommendation assistant
- **Target user:** loan restructuring officer at a bank
- **Pain today:** working out what a stressed borrower can repay and building restructuring options by hand is slow and error-prone, and delays push accounts toward NPA
- **What the agent does:** reads repayment history, bank transactions, income changes and past restructurings, estimates repayment capacity, and prepares several restructuring options (revised instalment, longer tenure)
- **What a human must still decide:** offer a restructuring, ask for more financial information, or refer the borrower for further assessment
- **Data:** made-up repayment histories, loan balances, bank statements, income records and loan agreements
- **Nobody yet does:** estimating a stressed borrower's repayment capacity from bank and income data, then producing several restructuring options whose schedules are checked by code against RBI eligibility rules and maximum repayment periods, for an officer to choose from