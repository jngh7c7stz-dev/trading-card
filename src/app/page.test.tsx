import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "./page";

describe("HomePage", () => {
  it("identifies the product as a local trading journal", () => {
    render(<HomePage />);

    expect(screen.getByRole("heading", { name: "交易卡片" })).toBeInTheDocument();
    expect(screen.getByText("本地数据")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "创建交易卡片" })).toHaveAttribute(
      "href",
      "/cards/new",
    );
  });
});
