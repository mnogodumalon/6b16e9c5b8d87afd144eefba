// Generated from the plan — the page „haus-anfragen“: its workings are the hook, its look the block list.
import { DesignedPage, type BlockDrawers } from '@/components/public/DesignedPage';
import { DesignedEntry } from '@/components/public/DesignedEntry';
import { PAGE_BLOCKS } from '@/config/designs';
import { useHausAnfragenPage } from '@/lib/journey/pages/HausAnfragen';

// the drawers of the block types this page has — nothing else is loaded with it
const DRAW = { entry: DesignedEntry } as unknown as BlockDrawers;

export default function HausAnfragen() {
  return <DesignedPage slug="haus-anfragen" blocks={PAGE_BLOCKS['haus-anfragen']} page={useHausAnfragenPage()} draw={DRAW} />;
}
