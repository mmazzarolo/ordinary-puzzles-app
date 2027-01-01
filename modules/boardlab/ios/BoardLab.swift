import ExpoModulesCore
import UIKit

// Only feedback crosses into UIKit. The board remains a shared UI worklet.
public final class BoardLabModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BoardLab")
    View(InkFeedback.self) {
      Events("onBoardKey")
      Prop("keyInput") { (view: InkFeedback, value: Bool) in
        view.keyInput = value
        view.updateFocus()
      }
      Prop("feedbackToken") { (view: InkFeedback, value: Int) in
        view.receive(value)
      }
    }
  }
}

final class InkFeedback: ExpoView {
  let onBoardKey = EventDispatcher()
  var keyInput = false
  override var canBecomeFirstResponder: Bool { keyInput && !UIAccessibility.isVoiceOverRunning }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    updateFocus()
  }

  func updateFocus() {
    if window != nil && canBecomeFirstResponder {
      becomeFirstResponder()
    } else if isFirstResponder {
      resignFirstResponder()
    }
  }

  override var keyCommands: [UIKeyCommand]? {
    guard canBecomeFirstResponder else { return nil }
    return [UIKeyCommand.inputUpArrow, UIKeyCommand.inputDownArrow,
            UIKeyCommand.inputLeftArrow, UIKeyCommand.inputRightArrow,
            " ", "\r", "z", "x", UIKeyCommand.inputEscape].map {
      UIKeyCommand(input: $0, modifierFlags: [], action: #selector(boardKey(_:)))
    }
  }
  @objc private func boardKey(_ sender: UIKeyCommand) {
    guard keyInput, let input = sender.input else { return }
    let names = [UIKeyCommand.inputUpArrow: "up", UIKeyCommand.inputDownArrow: "down",
                 UIKeyCommand.inputLeftArrow: "left", UIKeyCommand.inputRightArrow: "right",
                 UIKeyCommand.inputEscape: "escape", " ": "choose", "\r": "choose"]
    onBoardKey(["key": names[input] ?? input])
  }

  private let selection = UISelectionFeedbackGenerator()
  private let impact = UIImpactFeedbackGenerator(style: .light)
  private var lastTick: CFTimeInterval = 0
  private var lastToken = 0

  func receive(_ token: Int) {
    guard token > 0, token != lastToken, Thread.isMainThread else { return }
    lastToken = token
    let kind = token % 10
    if kind == 1 {
      selection.prepare()
      impact.prepare()
      lastTick = 0
      return
    }
    let now = CACurrentMediaTime()
    guard kind == 3 || (kind == 2 && now - lastTick >= 0.024) else { return }
    if kind == 3 {
      impact.impactOccurred()
      impact.prepare()
    } else {
      selection.selectionChanged()
      selection.prepare()
    }
    lastTick = now
  }
}
