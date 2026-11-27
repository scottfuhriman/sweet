# Architecture: notes-app

## Components
- App shell (WinUI 3): navigation, settings.
- NoteStore: create, read, update, delete over SQLite, write-ahead logging on.
- SearchService: FTS5 queries, debounced 150 ms.
- Exporter: note to Markdown file.

## Interfaces
- `INoteStore`: Add(Note), Update(Note), Delete(id), Get(id), List().
- `ISearchService`: Search(string query, int limit) returns note ids by rank.

## Cost
Local only: no hosting. AI build spend is the plan estimate.
