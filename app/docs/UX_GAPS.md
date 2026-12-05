# Research notes and UX gaps (2026-10-31)

Two searches, on outdoor-advertising marketplaces and on the Airbnb host dashboard. The first found buyer-side pages only; owner-side features of AdQuick were not found. The Airbnb sources are mostly vendor blogs, so their numbers are indicative, not official.

## What comparable products show

**Outdoor marketplaces (AdQuick and operators it sells for)**
- Price as what boards actually transact for, with a typical range (25th to 75th percentile) around a median, not a rate card. [AdQuick: what affects billboard rates](https://www.adquick.com/answers/billboards/what-factors-most-affect-billboard-advertising-rates)
- Verified audience impressions as the basis of price, and cost per thousand (CPM) as the comparison. [AdQuick: Los Angeles](https://www.adquick.com/billboard-locations/los-angeles-ca)
- Search by place, traffic data, side-by-side comparison, one dashboard to lock in and measure. [AdQuick: where to buy](https://www.adquick.com/answers/billboards/where-can-i-buy-billboard-advertising-space)
- Operators lean on inventory software to see every board, check availability and avoid selling the same board twice. [Billboard Insider: tools operators use](https://billboardinsider.com/?p=112744)

**Airbnb host tools**
- Occupancy (booked days over available days) and the link between price and occupancy. [Hostfully: Airbnb metrics](https://www.hostfully.com/blog/airbnb-metrics/)
- Response rate: answering requests within 24 hours is expected and affects ranking. [Uplisting: dashboard tips](https://www.uplisting.io/blog/airbnb-dashboard-tips)
- One calendar across listings, kept in sync, so nothing is double booked. [Hostex](https://hostex.io/integrations/airbnb/)
- A payout shown as price minus the platform's share, before it arrives. [Rental Scale-Up: Airbnb release notes](https://www.rentalscaleup.com/airbnb-winter-2023-release-updates-host-side/)

## Gaps found, and what was done

| Gap | Who it hurts | Status |
|---|---|---|
| Buyers cannot tell if a rent is fair. Marketplaces show cost per 1,000 people and a typical range. | Buyers | **Done.** The booking card says "About ₹X per 1,000 people passing" and whether that is above, in line with or below the area. |
| Owners set a price blind. Marketplaces anchor on typical transacted prices. | Owners | **Done.** In Add a board, the price step shows what boards in the chosen area rent for (low, middle, high). |
| An owner does not see that a high price is why a board sits still. | Owners | **Done.** The Overview's "Worth a look" flags a board that is above the area and sitting still. |
| Occupancy and the money it costs when low. | Owners | Already built (on rent, earned against possible). |
| What the owner will actually receive, before it arrives. | Owners | Already built (price after the 5% fee, paid, held, booked ahead). |
| One view of every board's state, to avoid surprises. | Owners | Already built (My boards table, status chips). |
| Response rate within 24 hours. | Owners and buyers | **Done, from real actions.** Overview counts the requests an owner answers and how many were within 24 hours ("You have answered 1 of 3, 1 within 24 hours"); nothing is shown until there is a reply to count. |
| Owners cannot block dates (maintenance, own use, a regular client). Calendar sync is a core host feature. | Owners | **Done.** The owner board page has an Availability calendar: press a free day to take it off the market, press its chip to put it back. Buyers see those days as held. |
| Transacted price history (what boards really sold for). | Buyers, owners | **Open.** Needs real bookings; the typical range today is from listed rents, and is labelled as such. |
| Verified audience (Geopath-style). | Buyers | **Open, and stated.** Audience figures stay estimates with a source and month. |
| Proof and measurement after a run. | Buyers | Already built (start and end proof, delivery states). |

## Rules this research confirms

- Show a comparison, not a bare number: a price against the area, earnings against what was possible.
- Time-limited actions go first (requests with hours left).
- Never show a statistic that has no data behind it.
