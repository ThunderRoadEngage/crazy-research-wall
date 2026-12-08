import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GroupCard, ZoneHeader } from '../src/wall/EntityNode';
import { emptySummary, COLLAPSE_STORAGE_PREFIX } from '../src/wall/zones';
import { payload, topic } from './fixtures';

const savePositions = vi.fn();
const savePosition = vi.fn();

vi.mock('../src/api', () => ({
  api: {
    listCases: vi.fn(async () => ({
      cases: [{ caseId: 'test-case', title: 'Test', status: 'open', summary: null }],
    })),
    graph: vi.fn(async () => payload),
    layout: vi.fn(async () => ({ caseId: 'test-case', positions: [] })),
    contradictions: vi.fn(async () => ({
      contradictions: [
        topic('C01', 'unresolved', {
          title: 'Where was he last seen',
          concerns: [{ id: 'D002', kind: 'Node', label: 'Report' }],
        }),
      ],
      evidence: [],
    })),
    nodeDetail: vi.fn(() => new Promise(() => {})),
    linkDetail: vi.fn(() => new Promise(() => {})),
    savePositions: (...a: unknown[]) => savePositions(...a),
    savePosition: (...a: unknown[]) => savePosition(...a),
  },
}));

afterEach(cleanup);

describe('GroupCard', () => {
  const summary = {
    ...emptySummary(),
    members: 84,
    byStatus: { suggested: 70, confirmed: 10, disputed: 4, rejected: 0 },
    contestedUnresolved: 9,
    contestedNarrowed: 3,
    internalLinks: 41,
    internalContested: 2,
    contested: 'unresolved' as const,
  };

  it('shows member, status and contested counts with a contested badge', () => {
    render(
      <GroupCard
        title="People"
        types={['Person']}
        summary={summary}
        highlighted={false}
        dimmed={false}
      />,
    );
    const card = screen.getByTestId('group-People');
    expect(within(card).getByText('84')).toBeTruthy();
    expect(within(card).getByText('70 suggested')).toBeTruthy();
    expect(within(card).getByText('10 confirmed')).toBeTruthy();
    expect(within(card).getByText('4 disputed')).toBeTruthy();
    expect(within(card).queryByText(/rejected/)).toBeNull();
    expect(within(card).getByText(/⚑ 12 contested/)).toBeTruthy();
    expect(within(card).getByText('9 unresolved, 3 narrowed')).toBeTruthy();
    expect(within(card).getByText(/41 links inside · ⚑ 2 contested/)).toBeTruthy();
    expect(within(card).getByText('contested').className).toContain('crw-badge-unresolved');
    expect(card.className).toContain('is-contested-unresolved');
  });

  it('has no contested badge when nothing inside is contested; narrowed is amber', () => {
    const { rerender } = render(
      <GroupCard
        title="Documents"
        types={['Document']}
        summary={{
          ...emptySummary(),
          members: 3,
          byStatus: { suggested: 3, confirmed: 0, disputed: 0, rejected: 0 },
        }}
        highlighted={false}
        dimmed={false}
      />,
    );
    expect(screen.queryByText('contested')).toBeNull();
    expect(screen.getByText('no contested cards')).toBeTruthy();
    rerender(
      <GroupCard
        title="Documents"
        types={['Document']}
        summary={{ ...emptySummary(), members: 3, contestedNarrowed: 1, contested: 'narrowed' }}
        highlighted={false}
        dimmed={false}
      />,
    );
    expect(screen.getByText('contested').className).toContain('crw-badge-narrowed');
  });

  it('expands from its keyboard-accessible button', () => {
    const onExpand = vi.fn();
    render(
      <GroupCard
        title="People"
        types={['Person']}
        summary={summary}
        highlighted={false}
        dimmed={false}
        onExpand={onExpand}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Expand People (84 cards)' });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(btn);
    expect(onExpand).toHaveBeenCalledOnce();
  });
});

describe('ZoneHeader', () => {
  it('shows name and count, toggles with aria-expanded', () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <ZoneHeader
        title="People"
        count={84}
        width={400}
        collapsed={false}
        forcedOpen={false}
        onToggle={onToggle}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Collapse People (84)' });
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.textContent).toContain('People');
    expect(btn.textContent).toContain('84');
    fireEvent.click(btn);
    expect(onToggle).toHaveBeenCalledOnce();
    rerender(
      <ZoneHeader
        title="People"
        count={84}
        width={400}
        collapsed
        forcedOpen={false}
        onToggle={onToggle}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Expand People (84)' }).getAttribute('aria-expanded'),
    ).toBe('false');
  });

  it('is disabled while open only for search hits', () => {
    render(
      <ZoneHeader
        title="People"
        count={4}
        width={400}
        collapsed={false}
        forcedOpen
        onToggle={vi.fn()}
      />,
    );
    const btn = screen.getByRole('button', {
      name: 'People: open for search hits',
    }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });
});

// ---- whole wall (React Flow in jsdom, API mocked) ---------------------------------------------

beforeAll(() => {
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO;
  (globalThis as unknown as { DOMMatrixReadOnly: unknown }).DOMMatrixReadOnly = class {
    m22 = 1;
    constructor() {}
  };
});

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/?case=test-case');
  savePositions.mockReset();
  savePosition.mockReset();
});

async function renderWall() {
  const { App } = await import('../src/App');
  render(<App />);
  await screen.findByTestId('card-L001');
}

describe('wall toolbar and collapse state', () => {
  it('Collapse all draws group cards, persists per case, and Expand all restores the cards', async () => {
    await renderWall();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    await screen.findByTestId('group-People');
    expect(screen.getByTestId('group-Documents')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(COLLAPSE_STORAGE_PREFIX + 'test-case')!)).toEqual([
      'person',
      'event',
      'place',
      'doc',
    ]);
    // People holds P001 (unresolved): the group card shows the contested badge.
    const people = screen.getByTestId('group-People');
    expect(within(people).getByText('contested')).toBeTruthy();
    // Counts only: the private witness's label never appears in a group card.
    expect(within(people).queryByText(/Witness/)).toBeNull();
    expect(screen.getByText(/collapsed zones/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    await waitFor(() => expect(screen.queryByTestId('group-People')).toBeNull());
    expect(localStorage.getItem(COLLAPSE_STORAGE_PREFIX + 'test-case')).toBe('[]');
    expect(screen.getByTestId('card-P029')).toBeTruthy();
    // Collapse state is never sent to the API.
    expect(savePositions).not.toHaveBeenCalled();
    expect(savePosition).not.toHaveBeenCalled();
  });

  it('restores the saved collapse state on reload and a zone header toggle expands it', async () => {
    localStorage.setItem(COLLAPSE_STORAGE_PREFIX + 'test-case', '["person"]');
    await renderWall();
    expect(await screen.findByTestId('group-People')).toBeTruthy();
    const toggle = await screen.findByLabelText('Expand People (2)');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.queryByTestId('group-People')).toBeNull());
    expect(localStorage.getItem(COLLAPSE_STORAGE_PREFIX + 'test-case')).toBe('[]');
  });

  it('a corrupt saved value falls back to all zones expanded', async () => {
    localStorage.setItem(COLLAPSE_STORAGE_PREFIX + 'test-case', 'not json');
    await renderWall();
    expect(screen.queryByTestId('group-People')).toBeNull();
  });

  it('selecting an unresolved contradiction expands the zones holding what it concerns', async () => {
    localStorage.setItem(COLLAPSE_STORAGE_PREFIX + 'test-case', '["person","doc"]');
    await renderWall();
    await screen.findByTestId('group-Documents');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Where was he last seen/ }));
    });
    await waitFor(() => expect(screen.queryByTestId('group-Documents')).toBeNull());
    expect(screen.getByTestId('group-People')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(COLLAPSE_STORAGE_PREFIX + 'test-case')!)).toEqual([
      'person',
    ]);
  });

  it('search opens zones holding hits without saving; Enter keeps them open', async () => {
    localStorage.setItem(COLLAPSE_STORAGE_PREFIX + 'test-case', '["doc"]');
    await renderWall();
    await screen.findByTestId('group-Documents');
    const box = screen.getByRole('searchbox', { name: 'Search' });
    fireEvent.change(box, { target: { value: 'report' } });
    await waitFor(() => expect(screen.queryByTestId('group-Documents')).toBeNull());
    expect(localStorage.getItem(COLLAPSE_STORAGE_PREFIX + 'test-case')).toBe('["doc"]');
    fireEvent.change(box, { target: { value: '' } });
    await screen.findByTestId('group-Documents');
    fireEvent.change(box, { target: { value: 'report' } });
    await waitFor(() => expect(screen.queryByTestId('group-Documents')).toBeNull());
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() =>
      expect(localStorage.getItem(COLLAPSE_STORAGE_PREFIX + 'test-case')).toBe('[]'),
    );
  });
});
