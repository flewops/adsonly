# Owner statistics: what is shown and why

A board owner has one job on this product: keep each board rented, at a fair price, with its papers in order. Every number on the owner pages exists to answer one of four questions. A number that answers none of them is not shown.

## The four questions

1. **Am I making money?** (outcome)
2. **Where am I losing money?** (the lever the owner can pull)
3. **What needs me today?** (time-limited actions)
4. **When do I get paid?** (trust and cash flow)

## Chosen statistics

| Statistic | Question | Why it earns its place | How it is worked out |
|---|---|---|---|
| Earned this month, with change on last month | 1 | The outcome the owner cares about most, with a trend so one slow month is not mistaken for a pattern. | Rent for the days on rent, less the 5% platform fee, for every board. |
| Share of days on rent (occupancy) | 2 | Revenue is rate times occupancy. Rate is a decision made once; occupancy is what moves month to month. Standard in outdoor media (sell-through). | Days booked in the month divided by days in the month. |
| Earned against what the board could earn | 2 | Turns occupancy into rupees: the gap is money left on the table. Owners act on rupees, not percentages. | Earned divided by the monthly rent at full occupancy. |
| Free days in the next 30 | 2 | The forward-looking twin of occupancy. It says whether to lower the rate or refresh the photos now, while it still matters. | Days with no booked or held range. |
| Next free date | 2, 3 | Tells the owner when a board becomes available, so a repeat advertiser can be offered the gap. | First day after the current bookings. |
| Rent per 1,000 people passing, against the area | 2 | The one price signal a buyer actually compares. A board far above the area's middle will sit still; far below leaves money behind. | Rent for 30 days divided by thousands of people passing in 30 days; compared with the median of other boards in the same area. Shown only when an audience figure exists. |
| Requests waiting, with hours left | 3 | A late reply loses the booking; the hold is released automatically. This is the only statistic with a clock on it, so it leads the overview. | Requests on boards where the owner confirms, and the time to the reply deadline. |
| Licence valid to, with days left | 3 | An expired licence blocks bookings. A date and a count of days gives warning before it costs money. | Licence validity against today. |
| Paid, held until the end proof, booked for next month | 4 | Owners ask "where is my money" more than anything else. The three buckets match the product's two-half payout rule. | Last month plus half of this month is paid; the other half of this month is held; next month is what is already booked. |
| Next payout and its date | 4 | A date and an amount remove the need to ask. | Half of the next run's rent, after the start proof is verified. |
| Earnings by month, six months | 1 | Seasonality: festivals and quarter ends. Six months is enough to see a pattern without noise. | Monthly totals. |

## Left out on purpose

- **Page views and saves.** They flatter and do not change a decision. Occupancy and price already say what to do.
- **Ratings and reviews.** Nothing in the product supports them yet, and an invented score would break the honesty rule.
- **Audience size on its own.** It is a property of the site, not something the owner can change. It appears only as the base of rent per 1,000 people.
- **Platform-wide averages.** Not an owner decision; only the same-area comparison is shown.

## Honesty

There are no real bookings behind these figures. They are worked out from each board's rent, its booked ranges and a steady background level (`src/domain/owner.ts`), and every owner page says so. Audience figures keep their source line elsewhere in the product.

## Where each one lives

- **Overview** (`/owner`): earned this month, boards running now, next payout, requests waiting (question 3), and "Worth a look" (licence ending soon, a board sitting still, a missing licence). Three numbers only; the rest is a click away.
- **My boards** (`/owner/boards`): one table, one row per board. Columns: status, on rent, free days in the next 30 and the next free date, earned against potential, rent with the area comparison, licence days left, photo age. Photo age is included because a board with an old photo is booked less; it turns orange past 90 days. Every column can be acted on; click a heading to sort.
- **Earnings** (`/owner/earnings`): where the money is (paid, held, booked ahead), earnings by month for 6 or 12 months, and earned against potential per board with the biggest gaps first.
