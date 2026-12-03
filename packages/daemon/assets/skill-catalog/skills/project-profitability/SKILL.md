---
name: project-profitability
description: Work out which clients and projects of an agency or consultancy make money, using delivery margin measured without pass-through costs, with billable utilization and realization to explain the result. Use when the user asks "which clients are profitable", "are we making money on this project", "what is our margin", "what is our utilization", "why is profit low", or for a monthly profitability review.
license: MIT
---

# Project profitability

The firm's total profit hides which clients and projects lose money. This skill gives the margin of each project and client, and the two numbers that usually explain a low one: how much of people's time was billable, and how much of that billable time was actually paid for.

## The three numbers

- **Delivery margin** (also called gross margin or contribution margin) = (net revenue − delivery cost) ÷ net revenue.
  - **Net revenue** is what the client paid for the firm's own work: the fee, minus pass-through costs such as media, printing and freelancer costs that are rebilled. Measuring on revenue that includes pass-through costs makes a project look less profitable than it is in some months and more in others.
  - **Delivery cost** is the cost of the hours spent on the project: hours times each person's cost per hour. Cost per hour = (salary + employer taxes + benefits) ÷ paid working hours per year. For freelancers, their actual charge.
- **Billable utilization** = billable hours ÷ available working hours, per person and for the firm. It shows whether people's time is going to client work at all.
- **Realization** = what was billed ÷ the standard value of the hours worked at the firm's list rates. It shows how much of the work was given away through discounts, write-offs, fixed fees that ran over and unbilled extra work.

Sources disagree on targets and most published figures come from software vendors. Give the firm's own trend first and use outside targets only as a rough guide, saying where they come from.

## 1. Gather

- Hours by person, project and client for the period, split into billable and non-billable (time app, such as Harvest).
- Each person's cost per hour. Salaries are private: ask the person for cost per hour per role or per person, or for a blended figure, rather than reading payroll unless they ask you to.
- Revenue by project for the period, on the same basis as the books (use the schedule from unbilled-work-and-retainers when the firm works on the accrual basis), and pass-through costs by project.
- List rates per role, for realization.

## 2. Calculate

Build a table per project, and roll it up per client:

| Project | Client | Model | Net revenue | Hours | Delivery cost | Delivery margin | Realization | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

And a table per person: available hours, billable hours, utilization, and the projects their time went to.

Check that hours in the profitability table add up to the hours in the time app, and that revenue adds up to the books for the period. Explain every difference.

## 3. Explain

For each project or client well below the firm's usual margin, name the likely cause with the evidence:

- low realization: fixed fee ran over budget, discounts, write-offs, unbilled extra requests;
- too many hours of senior people on work priced for junior people;
- scope that grew without a change order;
- a retainer used far beyond what it covers;
- low utilization firm-wide, which lowers every margin through overhead, rather than a single bad project.

## 4. Report

Give the person the client ranking (best to worst margin), the three projects that most need attention with the cause of each, utilization by person without blame (it is a planning number, not a performance score), and one or two concrete actions such as re-pricing a retainer, adding a change order or changing who works on what. Use the skill variance-analysis when they want month-on-month explanations, and kpi-dashboard-design when they want a standing dashboard.
