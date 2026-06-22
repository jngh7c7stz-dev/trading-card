import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CardDetailView } from "./card-detail-view";
import type { CardDetail } from "@/infrastructure/db/card-query";

describe("CardDetailView", () => {
  it("labels a closed card as archived and keeps its timeline visible", () => {
    render(<CardDetailView card={archivedCardFixture()} />);

    expect(screen.getByText("已清仓归档")).toBeInTheDocument();
    expect(screen.getByText("建仓")).toBeInTheDocument();
    expect(screen.getByText("清仓")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "上一轮交易 AAPL" }),
    ).toHaveAttribute("href", "/cards/previous-card");
  });

  it("shows logic versions in reverse chronological order", () => {
    render(<CardDetailView card={archivedCardFixture()} />);

    const versions = screen.getAllByTestId("logic-version");
    expect(within(versions[0]).getByText("版本 2")).toBeInTheDocument();
    expect(
      within(versions[0]).getByText("Post-earnings thesis refinement."),
    ).toBeInTheDocument();
    expect(within(versions[0]).getByText("2026-08-01")).toBeInTheDocument();
    expect(within(versions[1]).getByText("版本 1")).toBeInTheDocument();
    expect(
      within(versions[1]).getByText("Initial thesis capture."),
    ).toBeInTheDocument();
  });
});

function archivedCardFixture(): CardDetail {
  return {
    card: {
      id: "card-1",
      securityId: "security-1",
      tradeType: "FUNDAMENTAL",
      status: "ARCHIVED",
      openedTradeDate: "2026-06-12",
      closedTradeDate: "2026-09-18",
      previousCardId: "previous-card",
      createdAt: "2026-06-12T13:30:00.000Z",
      updatedAt: "2026-09-18T20:00:00.000Z",
    },
    security: {
      id: "security-1",
      symbol: "AAPL",
      name: "Apple Inc.",
      market: "US",
      exchangeTimezone: "America/New_York",
      currency: "USD",
      createdAt: "2026-06-12T13:30:00.000Z",
    },
    latestLogic: {
      id: "logic-2",
      cardId: "card-1",
      version: 2,
      coreThesis: "Services growth, buybacks, and AI attach broaden upside.",
      pricedIn: "Consensus models only modest services acceleration.",
      potentialSurprise: "AI-driven hardware refresh plus services monetization.",
      changeReason: "Post-earnings thesis refinement.",
      effectiveAt: "2026-08-01T13:30:00.000Z",
      confirmedAt: "2026-08-01T20:00:00.000Z",
    },
    logicVersions: [
      {
        id: "logic-1",
        cardId: "card-1",
        version: 1,
        coreThesis: "Services growth can exceed expectations.",
        pricedIn: "Market expects iPhone demand normalization.",
        potentialSurprise: "Services margin expansion remains underappreciated.",
        changeReason: "Initial thesis capture.",
        effectiveAt: "2026-06-12T13:30:00.000Z",
        confirmedAt: "2026-06-12T13:30:00.000Z",
      },
      {
        id: "logic-2",
        cardId: "card-1",
        version: 2,
        coreThesis: "Services growth, buybacks, and AI attach broaden upside.",
        pricedIn: "Consensus models only modest services acceleration.",
        potentialSurprise:
          "AI-driven hardware refresh plus services monetization.",
        changeReason: "Post-earnings thesis refinement.",
        effectiveAt: "2026-08-01T13:30:00.000Z",
        confirmedAt: "2026-08-01T20:00:00.000Z",
      },
    ],
    conditionsByCategory: {
      INVALIDATION: [],
      REDUCE: [],
      EXIT: [],
      REENTRY: [],
    },
    events: [
      {
        id: "event-1",
        cardId: "card-1",
        kind: "CARD_CREATED",
        occurredAt: "2026-06-12T13:30:00.000Z",
        recordedAt: "2026-06-12T13:30:00.000Z",
        summary: "Trading card created",
        payloadJson: null,
      },
      {
        id: "event-2",
        cardId: "card-1",
        kind: "CARD_ARCHIVED",
        occurredAt: "2026-09-18",
        recordedAt: "2026-09-18T20:00:00.000Z",
        summary: "Archived after full exit",
        payloadJson: null,
      },
    ],
    accountPositions: [
      {
        accountId: "ibkr",
        accountName: "IBKR",
        broker: "IBKR",
        position: {
          quantity: "0",
          averageCost: "0",
          realizedPnl: "199",
          totalCostBasis: "0",
        },
      },
    ],
    aggregatePosition: {
      quantity: "0",
      averageCost: "0",
      realizedPnl: "199",
      totalCostBasis: "0",
    },
    previousCard: {
      id: "previous-card",
      symbol: "AAPL",
      openedTradeDate: "2026-01-02",
      closedTradeDate: "2026-03-05",
    },
    nextCard: null,
  };
}
