import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReviewQueue } from "./review-queue";
import { SummaryCards } from "./summary-cards";

describe("dashboard components", () => {
  it("labels broker snapshots honestly and shows missing FX", () => {
    render(
      <SummaryCards
        snapshotTotals={[
          {
            currency: "USD",
            netLiquidation: "100000",
            lastSnapshotDate: "2026-06-01",
          },
        ]}
        cnyTotal={null}
        missingFx={["USD"]}
        activeCardCount={2}
      />,
    );

    expect(screen.getByText("券商快照")).toBeInTheDocument();
    expect(screen.getByText("缺少汇率：USD")).toBeInTheDocument();
    expect(screen.getByText("活跃卡片")).toBeInTheDocument();
  });

  it("shows only the review queue items supplied by the dashboard query", () => {
    render(
      <ReviewQueue
        items={[
          {
            conditionId: "condition-1",
            cardId: "card-1",
            symbol: "AAPL",
            category: "EXIT",
            status: "TRIGGERED",
            description: "Revenue guide broke the exit condition.",
            evidence: "Guidance was below threshold.",
            updatedAt: "2026-06-03T11:00:00.000Z",
          },
        ]}
      />,
    );

    expect(screen.getByRole("heading", { name: "待复核" })).toBeInTheDocument();
    expect(screen.getByText("AAPL · TRIGGERED")).toBeInTheDocument();
    expect(
      screen.getByText("Revenue guide broke the exit condition."),
    ).toBeInTheDocument();
  });
});
