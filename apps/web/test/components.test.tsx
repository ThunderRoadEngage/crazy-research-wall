import type { MediaMeta, NodeDetail } from '@crw/shared';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContradictionsPanel } from '../src/panels/ContradictionsPanel';
import { MediaList, NodeDetailView, StatusPill } from '../src/panels/DetailPanel';
import { EntityCard } from '../src/wall/EntityNode';
import { node, topic } from './fixtures';

afterEach(cleanup);

describe('EntityCard', () => {
  it('shows a contested badge only on entities a live contradiction concerns', () => {
    render(
      <>
        <EntityCard
          entity={node('P001', { contested: { state: 'unresolved', contradictionIds: ['C01'] } })}
          pinned={false}
          dimmed={false}
          highlighted={false}
          selected={false}
        />
        <EntityCard
          entity={node('P002', { contested: { state: 'narrowed', contradictionIds: ['C04'] } })}
          pinned={false}
          dimmed={false}
          highlighted={false}
          selected={false}
        />
        <EntityCard
          entity={node('P003')}
          pinned={false}
          dimmed={false}
          highlighted={false}
          selected={false}
        />
      </>,
    );
    const p1 = screen.getByTestId('card-P001');
    expect(within(p1).getByText('contested').className).toContain('crw-badge-unresolved');
    expect(within(screen.getByTestId('card-P002')).getByText('contested').className).toContain(
      'crw-badge-narrowed',
    );
    expect(within(screen.getByTestId('card-P003')).queryByText('contested')).toBeNull();
  });

  it('shows a private witness by the role-first label with a "by role" marker', () => {
    render(
      <EntityCard
        entity={node('P029', {
          label: 'Witness – group member made responsible for the children',
          privacy: 'private_witness',
        })}
        pinned={false}
        dimmed={false}
        highlighted={false}
        selected={false}
      />,
    );
    const card = screen.getByTestId('card-P029');
    expect(within(card).getByText(/^Witness – group member/)).toBeTruthy();
    expect(within(card).getByText('by role')).toBeTruthy();
  });

  it('pin button toggles without selecting the card', () => {
    const onTogglePin = vi.fn();
    render(
      <EntityCard
        entity={node('L001')}
        pinned
        dimmed={false}
        highlighted={false}
        selected={false}
        onTogglePin={onTogglePin}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Unpin card' });
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(btn);
    expect(onTogglePin).toHaveBeenCalledOnce();
  });
});

describe('StatusPill', () => {
  it.each(['suggested', 'confirmed', 'disputed', 'rejected'] as const)(
    'renders %s with its own style class',
    (s) => {
      render(<StatusPill status={s} />);
      const el = screen.getByText(s);
      expect(el.className).toBe('crw-status crw-status-' + s);
    },
  );
});

describe('ContradictionsPanel', () => {
  const items = [
    topic('C21', 'withdrawn', { title: 'Clothing worn' }),
    topic('C02', 'resolved'),
    topic('C10', 'unresolved'),
    topic('C04', 'narrowed'),
    topic('C06', 'unresolved', { concerns: [{ id: 'P001', kind: 'Node', label: 'Jaryd' }] }),
  ];

  function renderPanel(
    selectedId: string | null = null,
    onSelect = vi.fn(),
    onSelectEntity = vi.fn(),
  ) {
    render(
      <ContradictionsPanel
        contradictions={items}
        evidence={[]}
        selectedId={selectedId}
        onSelect={onSelect}
        onSelectEntity={onSelectEntity}
      />,
    );
    return { onSelect, onSelectEntity };
  }

  it('lists every unresolved topic first, as full cards', () => {
    renderPanel();
    const list = screen.getByTestId('unresolved-list');
    const ids = within(list)
      .getAllByRole('button')
      .map((b) => b.getAttribute('data-state') + ':' + b.textContent?.slice(0, 3));
    expect(ids).toEqual(['unresolved:C06', 'unresolved:C10']);
  });

  it('shows narrowed, resolved, then withdrawn as muted chips, withdrawn last with the CanAm label', () => {
    renderPanel();
    const chips = within(screen.getByTestId('muted-chips')).getAllByRole('button');
    expect(chips.map((c) => c.getAttribute('data-state'))).toEqual([
      'narrowed',
      'resolved',
      'withdrawn',
    ]);
    expect(chips[2]?.textContent).toContain('withdrawn - CanAm only');
  });

  it('selecting a topic reports it and shows what it concerns', () => {
    const { onSelect, onSelectEntity } = renderPanel('C06');
    fireEvent.click(screen.getByRole('button', { name: /C10/ }));
    expect(onSelect).toHaveBeenCalledWith('C10');
    fireEvent.click(screen.getByRole('button', { name: 'P001' }));
    expect(onSelectEntity).toHaveBeenCalledWith('node', 'P001');
  });
});

function detail(over: Partial<NodeDetail['node']>): NodeDetail {
  return {
    caseId: 'test-case',
    node: {
      id: 'P029',
      type: 'Person',
      label: 'Witness – group member made responsible for the children',
      status: 'suggested',
      privacy: 'private_witness',
      privacyBasis: 'role_label_name',
      aliases: [],
      properties: {},
      seedNotes: null,
      investigatorNotes: null,
      originalLabel: null,
      seed: { seedType: 'Person' },
      createdAt: null,
      updatedAt: null,
      updatedBy: null,
      ...over,
    },
    evidence: [],
    corroboration: { independentSources: 0, score: 0, groups: [] },
    documents: [],
    contradictions: [],
    media: [],
    links: [],
  };
}

describe('NodeDetailView privacy', () => {
  const noop = () => {};
  it('shows a private witness role-first with the ADR-009 note', () => {
    render(
      <NodeDetailView
        detail={detail({})}
        actor=""
        onEdit={async () => {}}
        onSelectLink={noop}
        onSelectNode={noop}
        onSelectContradiction={noop}
      />,
    );
    expect(screen.getByTestId('detail-title').textContent).toBe(
      'Witness – group member made responsible for the children',
    );
    expect(screen.getByTestId('privacy-note').textContent).toMatch(/shown by role, not by name/);
  });

  it('shows an official by recorded name', () => {
    render(
      <NodeDetailView
        detail={detail({
          id: 'P039',
          label: 'Investigator Name',
          privacy: null,
          privacyBasis: 'official_or_responder_public',
        })}
        actor="mystic"
        onEdit={async () => {}}
        onSelectLink={noop}
        onSelectNode={noop}
        onSelectContradiction={noop}
      />,
    );
    expect(screen.getByTestId('detail-title').textContent).toBe('Investigator Name');
    expect(screen.getByTestId('privacy-note').textContent).toMatch(/recorded name/);
  });

  it('cannot save an edit without an actor name', () => {
    render(
      <NodeDetailView
        detail={detail({})}
        actor=""
        onEdit={async () => {}}
        onSelectLink={noop}
        onSelectNode={noop}
        onSelectContradiction={noop}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit label / notes' }));
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('MediaList (ADR-008)', () => {
  const m = (over: Partial<MediaMeta>): MediaMeta => ({
    id: 'remains-1.jpg',
    relation: 'DEPICTS',
    caption: 'Caption text',
    sensitive: true,
    displayDefault: 'hidden',
    sensitivityReason: 'human_remains_minor',
    contentNote: null,
    fileMissing: false,
    thumbnailUrl: null,
    ...over,
  });

  it('hides sensitive media behind an intentional reveal and never renders an image', () => {
    const { container } = render(<MediaList media={[m({})]} />);
    expect(screen.queryByText('Caption text')).toBeNull();
    expect(screen.getByText(/Sensitive media hidden by default/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reveal/ }));
    expect(screen.getByText('Caption text')).toBeTruthy();
    expect(screen.getByText(/audited reveal of sensitive files is future work/)).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
  });
});
