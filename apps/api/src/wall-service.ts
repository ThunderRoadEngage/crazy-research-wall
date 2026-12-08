import {
  changeLinkStatus,
  changeNodeStatus,
  editNodeCard,
  getCase,
  getGraph,
  getLinkDetail,
  getNodeDetail,
  getWallLayout,
  listCases,
  listContradictions,
  listEvidenceSummaries,
  saveWallPositions,
  type Db,
  type LinkStatusChangeResult,
  type NodeCardEditResult,
  type NodeStatusChangeResult,
} from '@crw/cypher';
import type {
  Case,
  ChangeLinkStatusInput,
  ChangeNodeStatusInput,
  Contradiction,
  EditNodeCardInput,
  EvidenceSummary,
  GraphPayload,
  LinkDetail,
  LinkStatus,
  NodeDetail,
  SavePositionsInput,
  WallLayout,
} from '@crw/shared';

/**
 * Everything the wall routes need, as plain functions over the named queries in
 * packages/cypher. Routes depend on this interface so unit tests can run without Neo4j.
 */
export interface WallService {
  listCases(): Promise<Case[]>;
  getCase(caseId: string): Promise<Case | null>;
  getGraph(caseId: string, statuses?: LinkStatus[]): Promise<GraphPayload>;
  getLayout(caseId: string): Promise<WallLayout>;
  savePositions(input: SavePositionsInput): Promise<{ saved: number }>;
  listContradictions(caseId: string): Promise<Contradiction[]>;
  listEvidenceSummaries(caseId: string, ids: string[]): Promise<EvidenceSummary[]>;
  getNodeDetail(caseId: string, id: string): Promise<NodeDetail | null>;
  getLinkDetail(caseId: string, id: string): Promise<LinkDetail | null>;
  editNodeCard(input: EditNodeCardInput): Promise<NodeCardEditResult>;
  changeLinkStatus(input: ChangeLinkStatusInput): Promise<LinkStatusChangeResult>;
  changeNodeStatus(input: ChangeNodeStatusInput): Promise<NodeStatusChangeResult>;
}

export function createWallService(db: Db): WallService {
  return {
    listCases: () => listCases(db),
    getCase: (caseId) => getCase(db, { caseId }),
    getGraph: (caseId, statuses) => getGraph(db, { caseId, statuses }),
    getLayout: (caseId) => getWallLayout(db, { caseId }),
    savePositions: (input) => saveWallPositions(db, input),
    listContradictions: (caseId) => listContradictions(db, { caseId }),
    listEvidenceSummaries: (caseId, ids) => listEvidenceSummaries(db, { caseId, ids }),
    getNodeDetail: (caseId, id) => getNodeDetail(db, { caseId, id }),
    getLinkDetail: (caseId, id) => getLinkDetail(db, { caseId, id }),
    editNodeCard: (input) => editNodeCard(db, input),
    changeLinkStatus: (input) => changeLinkStatus(db, input),
    changeNodeStatus: (input) => changeNodeStatus(db, input),
  };
}
