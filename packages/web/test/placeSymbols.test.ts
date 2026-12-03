import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  AppsSymbol,
  BoardSymbol,
  CalendarSymbol,
  EmailSymbol,
  HomeSymbol,
  LibrarySymbol,
  PagesSymbol,
  ScheduleSymbol,
  SheetsAndSlidesSymbol,
  WaitingSymbol,
  WhiteboardsSymbol,
} from "../src/placeSymbols";

const CUT = [
  HomeSymbol,
  WaitingSymbol,
  PagesSymbol,
  SheetsAndSlidesSymbol,
  LibrarySymbol,
  WhiteboardsSymbol,
  BoardSymbol,
  CalendarSymbol,
  EmailSymbol,
  ScheduleSymbol,
];

describe("the coloured symbols of the rail's places", () => {
  it("gives every symbol on screen a cut-out of its own, so a hidden copy never blanks the one that shows", () => {
    // The same symbols twice, as on the rail and in the phone's list of places at once.
    const html = renderToStaticMarkup(createElement(Fragment, null, ...[...CUT, ...CUT].map((each, at) => createElement(each, { key: at }))));
    const made = [...html.matchAll(/<mask id="([^"]+)"/g)].map((match) => match[1]);
    const used = [...html.matchAll(/mask="url\(#([^)]+)\)"/g)].map((match) => match[1]);
    expect(made).toHaveLength(CUT.length * 2);
    expect(new Set(made).size).toBe(made.length);
    expect(used).toEqual(made);
    for (const id of made) expect(id).toMatch(/^[a-zA-Z0-9_-]+$/);
  });

  it("draws at the size asked for and is hidden from screen readers, which read the place's name instead", () => {
    for (const each of [...CUT, AppsSymbol]) {
      const html = renderToStaticMarkup(createElement(each, { size: 15 }));
      expect(html).toContain('width="15"');
      expect(html).toContain('height="15"');
      expect(html).toContain('aria-hidden="true"');
    }
  });

  it("colours Apps with the yellow, pink, blue and green of the places it holds", () => {
    const html = renderToStaticMarkup(createElement(AppsSymbol));
    for (const colour of ["#ffc23d", "#ff5c8a", "#4d9bff", "#2ecf9a"]) expect(html).toContain(colour);
  });
});
