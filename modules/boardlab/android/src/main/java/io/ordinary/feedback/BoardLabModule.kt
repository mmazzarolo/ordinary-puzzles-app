package io.ordinary.feedback

import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.View
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

class BoardLabModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BoardLab")
    View(InkFeedback::class) {
      Events("onBoardKey")
      Prop("keyInput") { view: InkFeedback, enabled: Boolean ->
        view.setKeyInput(enabled)
      }
      Prop("feedbackToken") { view: InkFeedback, token: Int ->
        view.receive(token)
      }
    }
  }
}

// B sends only haptic events here. Keep gesture and ink on the UI worklet.
// Android performs the feedback through the attached view and respects the
// user's system haptic setting without requesting vibrator permission.
class InkFeedback(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onBoardKey by EventDispatcher()
  private var lastToken = 0
  private var lastTick = 0L
  private var pending = 0
  private val play = Runnable {
    val kind = pending
    pending = 0
    if (kind != 0 && isAttachedToWindow && hasWindowFocus()) {
      val type = when {
        kind == 3 -> HapticFeedbackConstants.VIRTUAL_KEY
        Build.VERSION.SDK_INT >= 34 -> HapticFeedbackConstants.SEGMENT_FREQUENT_TICK
        else -> HapticFeedbackConstants.CLOCK_TICK
      }
      performHapticFeedback(type)
    }
  }

  init {
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  fun receive(token: Int) {
    if (token <= 0 || token == lastToken) return
    lastToken = token
    val kind = token % 10
    if (kind == 1) {
      lastTick = 0L
      return
    }
    val now = SystemClock.uptimeMillis()
    if (kind == 2 && now - lastTick < 24) return
    lastTick = now
    // Deliver after the gesture callback. Keep at most one pending tick and
    // give reaching the requested length priority over intermediate cells.
    if (pending == 0) post(play)
    pending = maxOf(kind, pending)
  }

  fun setKeyInput(enabled: Boolean) {
    isFocusableInTouchMode = enabled
    isFocusable = enabled
    if (enabled) requestFocus() else clearFocus()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (isFocusable) requestFocus()
  }

  override fun onDetachedFromWindow() {
    removeCallbacks(play)
    pending = 0
    super.onDetachedFromWindow()
  }

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    val name = when (event.keyCode) {
      KeyEvent.KEYCODE_DPAD_UP -> "up"
      KeyEvent.KEYCODE_DPAD_DOWN -> "down"
      KeyEvent.KEYCODE_DPAD_LEFT -> "left"
      KeyEvent.KEYCODE_DPAD_RIGHT -> "right"
      KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_DPAD_CENTER -> "choose"
      KeyEvent.KEYCODE_ESCAPE -> "escape"
      KeyEvent.KEYCODE_Z -> "z"
      KeyEvent.KEYCODE_X -> "x"
      else -> return super.dispatchKeyEvent(event)
    }
    if (event.action == KeyEvent.ACTION_DOWN && (name != "choose" || event.repeatCount == 0)) {
      onBoardKey(mapOf("key" to name))
    }
    return true
  }
}
