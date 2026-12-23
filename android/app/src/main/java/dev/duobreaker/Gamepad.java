package dev.duobreaker;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;

import java.util.Locale;

/** Translates controller events into the game's input messages. */
final class Gamepad {
    private final Bridge bridge;
    private float lastX;
    private float lastY;
    private int hatX;
    private int hatY;

    Gamepad(Bridge bridge) {
        this.bridge = bridge;
    }

    private static String name(int keyCode) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_DPAD_LEFT: return "left";
            case KeyEvent.KEYCODE_DPAD_RIGHT: return "right";
            case KeyEvent.KEYCODE_DPAD_UP: return "up";
            case KeyEvent.KEYCODE_DPAD_DOWN: return "down";
            case KeyEvent.KEYCODE_BUTTON_A:
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_SPACE: return "a";
            case KeyEvent.KEYCODE_BUTTON_B: return "b";
            case KeyEvent.KEYCODE_BUTTON_X: return "x";
            case KeyEvent.KEYCODE_BUTTON_Y: return "y";
            case KeyEvent.KEYCODE_BUTTON_L1:
            case KeyEvent.KEYCODE_BUTTON_L2: return "l1";
            case KeyEvent.KEYCODE_BUTTON_R1:
            case KeyEvent.KEYCODE_BUTTON_R2: return "r1";
            case KeyEvent.KEYCODE_BUTTON_START: return "start";
            case KeyEvent.KEYCODE_BACK: return "back";
            default: return null;
        }
    }

    boolean onKey(KeyEvent event) {
        String key = name(event.getKeyCode());
        if (key == null) return false; // Volume and power keys stay with the system.
        boolean down = event.getAction() == KeyEvent.ACTION_DOWN;
        if (!down || event.getRepeatCount() == 0) send(key, down);
        return true;
    }

    boolean onMotion(MotionEvent event) {
        if ((event.getSource() & InputDevice.SOURCE_JOYSTICK) != InputDevice.SOURCE_JOYSTICK
                || event.getAction() != MotionEvent.ACTION_MOVE) {
            return false;
        }
        // Either stick steers: take whichever is pushed further.
        float left = event.getAxisValue(MotionEvent.AXIS_X);
        float right = event.getAxisValue(MotionEvent.AXIS_Z);
        float x = Math.abs(left) >= Math.abs(right) ? left : right;
        float y = event.getAxisValue(MotionEvent.AXIS_Y);
        if (Math.abs(x - lastX) > 0.01f || Math.abs(y - lastY) > 0.01f) {
            lastX = x;
            lastY = y;
            bridge.push(String.format(Locale.ROOT, "{\"t\":\"axis\",\"x\":%.3f,\"y\":%.3f}", x, y));
        }

        int newHatX = Math.round(event.getAxisValue(MotionEvent.AXIS_HAT_X));
        int newHatY = Math.round(event.getAxisValue(MotionEvent.AXIS_HAT_Y));
        hat(hatX, newHatX, "left", "right");
        hat(hatY, newHatY, "up", "down");
        hatX = newHatX;
        hatY = newHatY;
        return true;
    }

    private void hat(int before, int now, String negative, String positive) {
        if (before == now) return;
        if (before != 0) send(before < 0 ? negative : positive, false);
        if (now != 0) send(now < 0 ? negative : positive, true);
    }

    private void send(String key, boolean down) {
        bridge.push("{\"t\":\"key\",\"k\":\"" + key + "\",\"down\":" + down + "}");
    }
}
