import { useEffect } from 'react';
import { useStore } from './store';
import { FilterPills } from './ui/FilterPills';
import { Globe } from './ui/Globe';
import { InspectorCard } from './ui/InspectorCard';
import { LiveFeed } from './ui/LiveFeed';
import { TopBar } from './ui/TopBar';

export default function App() {
  useEffect(() => {
    useStore.getState().init();
  }, []);

  return (
    <div className="app">
      <Globe />
      <div className="scrim" aria-hidden="true" />
      <TopBar />
      <main className="left-panel">
        <p className="eyebrow">Live XRP Ledger transactions</p>
        <h1>
          <span>Watch the ledger move.</span><span>Filter every transaction.</span>
        </h1>
        <p className="intro">
          Every validated mainnet transaction becomes an arc between the places its accounts map to. Filter by RWA,
          token, escrow, direct XRP, DEX / AMM or NFT activity.
        </p>
        <FilterPills />
        <LiveFeed />
        <p className="disclosure">
          Locations are inferred: known issuers and entities use their real city; other addresses are placed on a
          deterministic approximate hub. Drag the globe to rotate. Click an arc or feed row for details.
        </p>
      </main>
      <InspectorCard />
    </div>
  );
}
