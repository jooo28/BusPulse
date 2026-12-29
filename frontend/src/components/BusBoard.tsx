import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useMediaQuery } from '../lib/hooks';
import { stopsAhead } from '../lib/route-position';
import { useSettings } from '../lib/settings';
import type { Activity, Bus } from '../lib/types';
import { LastSpeed, LastUpdate, NextStop, RouteName, RoutePositionText } from './fleet-ui';
import { SignalStrip } from './SignalStrip';
import { Plate, StatusMark } from './ui';

type Props = {
  buses: Bus[];
  /** Choosing a bus opens it in place; without this, its own page opens. */
  onSelect?: (id: string) => void;
  /** Adds the last hour of signal. */
  activity?: Activity | null;
};

const TARGET = 'text-left text-base font-bold underline-offset-4 hover:underline after:absolute after:inset-0';

function Name({ bus, onSelect }: { bus: Bus; onSelect?: Props['onSelect'] }) {
  return onSelect
    ? <button type="button" onClick={() => onSelect(bus.id)} className={TARGET}>{bus.name}</button>
    : <Link to={`/bus/${bus.id}`} className={TARGET}>{bus.name}</Link>;
}

function Position({ bus }: { bus: Bus }) {
  return <span className="empty:hidden"><RoutePositionText bus={bus} /></span>;
}

function Item({ bus, onSelect, activity }: { bus: Bus } & Omit<Props, 'buses'>) {
  const { t } = useSettings();
  return (
    <li className="relative flex flex-col gap-1 border-b border-line py-3 active:bg-sunken">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"><Name bus={bus} onSelect={onSelect} />{bus.plate && <Plate>{bus.plate}</Plate>}</span>
        <span className="text-lg font-bold whitespace-nowrap"><LastSpeed bus={bus} /></span>
      </div>
      <Position bus={bus} />
      {stopsAhead(bus).next && <p className="text-sm">{t.bus.next}: <b className="font-semibold"><NextStop bus={bus} /></b></p>}
      <div className="flex items-center justify-between gap-3 text-sm"><StatusMark status={bus.status} /><span className="text-muted"><LastUpdate bus={bus} /></span></div>
      {activity !== undefined && <SignalStrip activity={activity} busId={bus.id} className="mt-1" />}
    </li>
  );
}

/** Every bus as one line, like a departures board. On phones each line folds into a block. */
export function BusBoard({ buses, onSelect, activity }: Props) {
  const { t } = useSettings();
  const isWide = useMediaQuery('(min-width: 48rem)');
  if (!isWide) return <ul className="border-t border-line">{buses.map((bus) => <Item key={bus.id} bus={bus} onSelect={onSelect} activity={activity} />)}</ul>;

  const heading = (text: ReactNode, className = '') => <th scope="col" className={`py-2 pr-5 font-semibold ${className}`}>{text}</th>;
  return (
    <table className="w-full text-left">
      <thead className="sticky top-0 z-10 bg-(--board,var(--page)) text-sm text-muted">
        <tr>
          {heading(t.board.bus)}
          {heading(t.board.status)}
          {heading(t.board.position)}
          {heading(t.bus.next, 'max-lg:hidden')}
          {heading(t.board.speed, 'text-right')}
          {activity !== undefined && heading(t.operations.signal, 'w-[22%] pl-3 max-lg:hidden')}
          {heading(t.board.updated, 'pr-0! text-right')}
        </tr>
      </thead>
      <tbody>
        {buses.map((bus) => (
          <tr key={bus.id} className="border-t border-line align-top transition-colors duration-100 hover:bg-sunken [&>*]:py-3 [&>*]:pr-5">
            <th scope="row" className="relative font-normal"><Name bus={bus} onSelect={onSelect} />{bus.plate && <span className="mt-0.5 block text-sm text-muted">{bus.plate}</span>}</th>
            <td><StatusMark status={bus.status} /></td>
            <td><Position bus={bus} />{bus.route && <span className="block text-sm text-muted"><RouteName route={bus.route} /></span>}</td>
            <td className="font-semibold max-lg:hidden"><NextStop bus={bus} /></td>
            <td className="text-right font-bold whitespace-nowrap"><LastSpeed bus={bus} /></td>
            {activity !== undefined && <td className="pl-3 max-lg:hidden"><SignalStrip activity={activity} busId={bus.id} /></td>}
            <td className="pr-0! text-right whitespace-nowrap text-muted"><LastUpdate bus={bus} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
