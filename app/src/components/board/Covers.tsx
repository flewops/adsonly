import { monthlyRent } from '../../data/boards';
import { formatMoney } from '../../domain/money';
import type { Board, ServiceSel } from '../../domain/types';
import { Icon, type IconName } from '../Icon';

type Row = { icon: IconName; label: string; who: string; price: string };

/**
 * Who covers what. The owner's rent covers the space, the light and the proof; the crew who print and put the board up are a
 * named partner, paid by you only when you pick them. Anything you did not pick is simply left out.
 */
export function Covers({ b, services }: { b: Board; services: ServiceSel }) {
  const sr = b.serviceRates;
  const area = b.sizeFt.w * b.sizeFt.h;
  const yours: Row[] = [];
  if (services.printing && sr.printingPerSqFt !== undefined) yours.push({ icon: 'image', label: 'Printing', who: `Print crew, ${sr.providerName}`, price: formatMoney(sr.printingPerSqFt * area) });
  if (services.mounting && sr.mountingPerSqFt !== undefined) yours.push({ icon: 'walk', label: 'Installation', who: `Fitting crew, ${sr.providerName}`, price: formatMoney(sr.mountingPerSqFt * area) });
  if (services.removal && sr.removalPerSqFt !== undefined) yours.push({ icon: 'refresh', label: 'Removal', who: `Fitting crew, ${sr.providerName}`, price: formatMoney(sr.removalPerSqFt * area) });
  const left = b.excluded.filter((x) => !/creative design|gst|printing|mounting|removal/i.test(x));

  return (
    <div className="cv">
      <section aria-labelledby="cv-owner">
        <h3 id="cv-owner">
          <span>The owner covers</span>
          <small>Included in the {formatMoney(monthlyRent(b))} rent</small>
        </h3>
        <ul>
          {b.included.map((x) => (
            <li key={x}>
              <Icon name="check" size={18} />
              <span>{x}</span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="cv-you">
        <h3 id="cv-you">
          <span>You cover</span>
          <small>{yours.length ? 'Done by the crew you picked' : 'Nothing extra'}</small>
        </h3>
        {yours.length ? (
          <ul>
            {yours.map((x) => (
              <li key={x.label}>
                <Icon name={x.icon} size={18} />
                <span>
                  {x.label}
                  <small>{x.who}</small>
                </span>
                <b className="tabular">{x.price}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cv-none">You only pay the rent. Printing and fitting crews are optional extras you can add while booking.</p>
        )}
      </section>
      {left.length > 0 && (
        <section aria-labelledby="cv-not">
          <h3 id="cv-not">
            <span>Not included</span>
          </h3>
          <ul>
            {left.map((x) => (
              <li key={x} className="is-out">
                <Icon name="x" size={18} />
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
