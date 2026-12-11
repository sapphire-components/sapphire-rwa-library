---
name: normalize-flows
description: Normalize the Start position and vertical spacing of every screen and block handler, and lay out the screens and blocks on every UI flow canvas on a grid, in an OutSystems module through the sapphire-dev Service Studio MCP.
disable-model-invocation: true
argument-hint: <ModuleName>
---

# Normalize flows

Normalize the client action handlers and the UI flow canvases in one module. The module name is the skill argument (`$ARGUMENTS` in Claude Code) or the module the user named in the request. Below, "the module" means that name.

If no module name was given, ask for one and stop.

## Reference layout

The reference is the OnReady handler on screen Locale in module `RW_DesignSystem`.

| Setting | Value |
| --- | --- |
| Start X | 914 |
| Start Y | 686 |
| Vertical step between rows | 2057 |
| Row and column tolerance | 600 |

## Rules

- Start moves to X 914, Y 686.
- Single-column flow: every node is within 600 of Start horizontally. Every node snaps to X 914.
- Branching flow: the whole flow shifts horizontally with Start, so branches keep their layout.
- Rows: nodes whose Y values are within 600 of each other form one row. Rows are re-spaced at 2057, ordered as before, with the Start row at Y 686. Nodes that shared a row keep sharing it.

## Flow canvas layout

The screens, blocks and other items on each UI flow canvas snap to the grid Service Studio uses when it places them.

| Setting | Value |
| --- | --- |
| First item X, Y | 1000, 1000 |
| Column step | 2743 |
| Row step | 1828 |
| Columns per row | 5 |
| Row tolerance | 914 |

- Items whose Y values are within 914 of each other form one row. Rows are read top to bottom, and items in a row left to right. Items at the same position keep their model order.
- In that reading order, items fill the grid left to right, five per row. This also separates items that sit on top of each other.
- `ArrangeAllNodes()` on a flow does nothing (checked 2026-12-11), so the script sets positions itself.

## Scope

- Include screen actions on every screen and block actions on every block in the module.
- Include every item on every UI flow canvas, as described in Flow canvas layout.
- Skip module-level client actions, such as BuildColors or BuildDocumentation.
- Never publish.

## Steps

1. Call `createSessionToken` once with `clientName` set to the tool you are running in (`Claude Code` or `Cursor`), unless this session already holds a token. Pass the token to every other sapphire-dev call.
2. Call `listApps`. If the module is missing or `isOpen` is false, tell the user to open it in Service Studio and stop.
3. Call `startOmlEditSession` on the module. If a session is already open, call `endOmlEditSession` first.
4. Call `applyModelApiCode` with the script below. Use these imports exactly:
   `["OutSystems.Model", "OutSystems.Model.Logic", "OutSystems.Model.UI.Mobile"]`
5. Report any validation messages, and say which ones were already in the module. Missing roles and unused elements are usually pre-existing.
6. Call `omlMerge` with the returned `mutatedOmlPath`.
   - If it returns `merged: false` because the merge was cancelled, report that and don't retry.
   - If it times out, the Compare and Merge window is probably waiting for the user. Read back a handler before deciding whether the merge landed.
7. Verify by reading two blocks or screens with `getSerializedObjectByNameAndType`. Pick ones with several handlers, and a branching flow if there is one.
   - Object types: `OutSystems.Model.UI.Mobile.IMobileScreen` or `OutSystems.Model.UI.Mobile.IMobileBlock`.
   - A large result gets saved to a file. Parse it with PowerShell, because Python isn't installed:

     ```powershell
     $t = Get-Content -Raw "<saved file>"; $s = ($t | ConvertFrom-Json).result; $s = $s.Substring($s.IndexOf('{'), $s.LastIndexOf('}') - $s.IndexOf('{') + 1); $d = $s | ConvertFrom-Json; foreach ($a in $d.ScreenActions) { "$($a.Name): " + (($a.Nodes | ForEach-Object { "$($_.Object)($($_.X),$($_.Y))" }) -join ' ') }
     ```

   - To check the flow canvases, run a probe that lists each flow's node positions and ends with `throw new Exception("PROBE:" + s);`. Every position must be on the grid, with no two items sharing one.
8. Call `endOmlEditSession`. It reports `discardedChanges: true`. That only drops the working copy, and merged changes stay in the module.
9. Tell the user what changed, what you verified, and that nothing was published.

## Script

```csharp
eSpace => {
  const int SX = 914; const int SY = 686; const int STEP = 2057; const int TOL = 600;
  foreach (var flow in eSpace.MobileFlows.ToList()) {
    var screenActions = flow.Nodes.OfType<IMobileScreen>().SelectMany(s => s.ScreenActions).ToList();
    var blockActions = flow.Nodes.OfType<IMobileBlock>().SelectMany(b => b.ScreenActions).ToList();
    foreach (var a in screenActions.Concat(blockActions)) {
      var nodes = a.Nodes.ToList();
      var st = nodes.OfType<OutSystems.Model.Logic.Nodes.IStartNode>().FirstOrDefault();
      if (st == null) continue;
      int sx = st.HorizontalPosition; int sy = st.VerticalPosition;
      bool single = nodes.All(n => (n.HorizontalPosition - sx) <= TOL && (sx - n.HorizontalPosition) <= TOL);
      var ys = nodes.Select(n => n.VerticalPosition).OrderBy(y => y).ToArray();
      var starts = ys.Where((y, i) => i == 0 || y - ys[i - 1] > TOL).ToArray();
      int sr = starts.Count(c => c <= sy) - 1;
      foreach (var n in nodes) {
        int r = starts.Count(c => c <= n.VerticalPosition) - 1;
        int nx = single ? SX : n.HorizontalPosition + (SX - sx);
        int ny = SY + (r - sr) * STEP;
        n.HorizontalPosition = nx;
        n.VerticalPosition = ny;
      }
    }
  }
  const int GX = 1000; const int GY = 1000; const int GSX = 2743; const int GSY = 1828; const int COLS = 5; const int GTOL = 914;
  foreach (var flow in eSpace.MobileFlows.ToList()) {
    var items = flow.Nodes.ToList();
    if (items.Count == 0) continue;
    var ys = items.Select(n => n.VerticalPosition).OrderBy(y => y).ToArray();
    var starts = ys.Where((y, i) => i == 0 || y - ys[i - 1] > GTOL).ToArray();
    var ordered = items
      .Select((n, i) => new { n, i, r = starts.Count(c => c <= n.VerticalPosition) - 1 })
      .OrderBy(t => t.r).ThenBy(t => t.n.HorizontalPosition).ThenBy(t => t.i)
      .Select(t => t.n).ToList();
    for (int k = 0; k < ordered.Count; k++) {
      ordered[k].HorizontalPosition = GX + (k % COLS) * GSX;
      ordered[k].VerticalPosition = GY + (k / COLS) * GSY;
    }
  }
}
```

## Sandbox gotchas

- Imports must be `OutSystems.Model` or one of its sub-namespaces. Importing `System` is rejected.
- The code must not contain `Console` or any `System.`-qualified name. To see values, end the lambda with `throw new Exception("PROBE:" + s);`, using the unqualified `Exception`. The text comes back in `exceptionMessage`, and nothing is saved.
- LINQ methods like `ToList`, `OfType` and `Select` work without an import.
- `IStartNode` must be fully qualified as `OutSystems.Model.Logic.Nodes.IStartNode`. The bare name clashes with the BusinessProcesses one.
- No eSpace.Save call is needed, because the host adds it.
- For the full Model API contract, see the servicestudio-mcp-oml skill.
