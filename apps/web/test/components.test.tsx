import type { LinkDetail, MediaMeta, NodeDetail } from '@crw/shared';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContradictionsPanel } from '../src/panels/ContradictionsPanel';
import { LinkDetailView, MediaList, NodeDetailView, StatusPill } from '../src/panels/DetailPanel';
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
    audit: [],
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
        onChangeStatus={async () => {}}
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
        onChangeStatus={async () => {}}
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
        onChangeStatus={async () => {}}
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

// ---------------------------------------------------------------------------------------------
// Review status control (ADR-018): node and link
// ---------------------------------------------------------------------------------------------

function renderNode(
  over: Partial<NodeDetail['node']>,
  actor = 'mystic',
  extra: Partial<NodeDetail> = {},
) {
  const onChangeStatus = vi.fn(async () => {});
  const noop = () => {};
  render(
    <NodeDetailView
      detail={{ ...detail(over), ...extra }}
      actor={actor}
      onEdit={async () => {}}
      onChangeStatus={onChangeStatus}
      onSelectLink={noop}
      onSelectNode={noop}
      onSelectContradiction={noop}
    />,
  );
  return {
    onChangeStatus,
    get control() {
      return screen.getByTestId('entity-status-control');
    },
  };
}

const statusButtons = (control: HTMLElement) =>
  within(control)
    .getAllByRole('button')
    .map((b) => b.textContent);

describe('NodeDetailView status control (ADR-018 §1)', () => {
  it.each([
    ['suggested', ['Confirm', 'Dispute', 'Reject']],
    ['confirmed', ['Dispute', 'Reject']],
    ['disputed', ['Confirm', 'Reject']],
  ] as const)('%s shows buttons for the allowed transitions only', (status, expected) => {
    const { control } = renderNode({ status });
    expect(statusButtons(control)).toEqual(expected);
  });

  it('rejected is terminal: no buttons', () => {
    renderNode({ status: 'rejected' });
    const control = screen.queryByTestId('entity-status-control');
    expect(control).toBeNull();
    expect(screen.getByText(/Rejected entities are final/)).toBeTruthy();
  });

  it('needs an actor: buttons are disabled without "Acting as"', () => {
    const { control } = renderNode({}, '');
    for (const b of within(control).getAllByRole('button')) {
      expect((b as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it('confirm submits with an optional reason', async () => {
    const { onChangeStatus } = renderNode({});
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    const submit = screen.getByRole('button', { name: 'Confirm entity' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await vi.waitFor(() => expect(onChangeStatus).toHaveBeenCalledWith('confirmed', null));
  });

  it.each(['Dispute', 'Reject'] as const)(
    '%s requires a reason: submit is disabled until the textarea has text',
    async (verb) => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const { onChangeStatus } = renderNode({});
      fireEvent.click(screen.getByRole('button', { name: verb }));
      const box = screen.getByRole('textbox', { name: /Reason \(required/ });
      const submit = screen.getByRole('button', { name: verb + ' entity' }) as HTMLButtonElement;
      expect(submit.disabled).toBe(true);
      fireEvent.change(box, { target: { value: '   ' } });
      expect(submit.disabled).toBe(true);
      fireEvent.change(box, { target: { value: '  duplicate of P002 ' } });
      expect(submit.disabled).toBe(false);
      fireEvent.click(submit);
      const to = verb === 'Reject' ? 'rejected' : 'disputed';
      await vi.waitFor(() => expect(onChangeStatus).toHaveBeenCalledWith(to, 'duplicate of P002'));
      expect(confirm).toHaveBeenCalledTimes(verb === 'Reject' ? 1 : 0);
      confirm.mockRestore();
    },
  );

  it('asks for confirmation before rejecting and does nothing if declined', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { onChangeStatus } = renderNode({});
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.change(screen.getByRole('textbox', { name: /Reason/ }), {
      target: { value: 'not a real entity' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reject entity' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(onChangeStatus).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('shows the history with reasons, newest first', () => {
    renderNode({ status: 'disputed' }, 'mystic', {
      audit: [
        {
          id: 'a2',
          action: 'node.status_change',
          actorKind: 'human',
          actorId: 'mystic',
          from: 'confirmed',
          to: 'disputed',
          reason: 'EV044 places him elsewhere',
          at: '2026-12-07T10:00:00Z',
        },
        {
          id: 'a1',
          action: 'node.status_change',
          actorKind: 'human',
          actorId: 'mystic',
          from: 'suggested',
          to: 'confirmed',
          reason: null,
          at: '2026-12-06T10:00:00Z',
        },
      ],
    });
    const items = within(screen.getByTestId('audit-history')).getAllByRole('listitem');
    expect(items[0]?.textContent).toContain('confirmed → disputed');
    expect(items[0]?.textContent).toContain('EV044 places him elsewhere');
    expect(items[1]?.textContent).toContain('suggested → confirmed');
  });
});

function linkDetail(
  status: LinkDetail['link']['status'],
  audit: LinkDetail['audit'] = [],
): LinkDetail {
  return {
    caseId: 'test-case',
    link: {
      id: 'R010',
      caseId: 'test-case',
      fromId: 'P001',
      toId: 'L001',
      type: 'SEEN_AT',
      qualifier: null,
      status,
      confidence: 0.5,
      createdBy: 'investigator',
      createdAt: '2026-12-04T00:00:00Z',
      updatedAt: '2026-12-04T00:00:00Z',
      provenance: null,
      evidenceCount: 1,
      unsourced: false,
    },
    source: { id: 'P001', type: 'Person', label: 'Jaryd' },
    target: { id: 'L001', type: 'Location', label: 'Trail' },
    seed: {},
    evidence: [],
    corroboration: { independentSources: 0, score: 0, groups: [] },
    documents: [],
    contradictions: [],
    audit,
  };
}

describe('LinkDetailView status control (ADR-018 §2)', () => {
  it('requires a reason to dispute a link and shows reasons in history', async () => {
    const onChangeStatus = vi.fn(async () => {});
    render(
      <LinkDetailView
        detail={linkDetail('confirmed', [
          {
            id: 'a1',
            action: 'link.status_change',
            actorKind: 'human',
            actorId: 'mystic',
            from: 'suggested',
            to: 'confirmed',
            reason: 'EV001',
            at: '2026-12-05T00:00:00Z',
          },
        ])}
        actor="mystic"
        onChangeStatus={onChangeStatus}
        onSelectNode={() => {}}
        onSelectContradiction={() => {}}
      />,
    );
    const control = screen.getByTestId('link-status-control');
    expect(statusButtons(control)).toEqual(['Dispute', 'Reject']);
    fireEvent.click(screen.getByRole('button', { name: 'Dispute' }));
    const submit = screen.getByRole('button', { name: 'Dispute link' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: /Reason \(required/ }), {
      target: { value: 'EV012' },
    });
    fireEvent.click(submit);
    await vi.waitFor(() => expect(onChangeStatus).toHaveBeenCalledWith('disputed', 'EV012'));
    expect(screen.getByTestId('audit-history').textContent).toContain('EV001');
  });

  it('rejected links show no buttons', () => {
    render(
      <LinkDetailView
        detail={linkDetail('rejected')}
        actor="mystic"
        onChangeStatus={async () => {}}
        onSelectNode={() => {}}
        onSelectContradiction={() => {}}
      />,
    );
    expect(screen.queryByTestId('link-status-control')).toBeNull();
    expect(screen.getByText(/Rejected links are final/)).toBeTruthy();
  });
});
