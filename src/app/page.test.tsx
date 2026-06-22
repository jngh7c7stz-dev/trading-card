import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "./page";

vi.mock("./read-db", () => ({
  withReadDatabase: (
    read: (context: {
      dashboard: { getDashboard: () => Record<string, unknown> };
    }) => unknown,
  ) =>
    read({
      dashboard: {
        getDashboard: () => ({
          snapshotTotals: [],
          cnyTotal: null,
          missingFx: [],
          activeCards: [],
          positions: [],
          netWorthSeries: [],
          recentEvents: [],
          reviewQueue: [],
        }),
      },
    }),
}));

describe("HomePage", () => {
  it("identifies the product as a local trading journal", () => {
    render(<HomePage />);

    expect(screen.getByRole("heading", { name: "交易卡片" })).toBeInTheDocument();
    expect(screen.getByText("本地数据")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "创建交易卡片" })[0]).toHaveAttribute(
      "href",
      "/cards/new",
    );
    expect(screen.getByText("券商快照")).toBeInTheDocument();
  });
});
