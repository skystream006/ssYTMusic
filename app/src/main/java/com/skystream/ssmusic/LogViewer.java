package com.skystream.ssmusic;

import android.graphics.Typeface;
import android.widget.Button;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;

/** Displays a selectable snapshot of the private diagnostic log. */
final class LogViewer {
    private LogViewer() {
    }

    static void show(AppCompatActivity activity) {
        TextView text = new TextView(activity);
        text.setTextIsSelectable(true);
        text.setTypeface(Typeface.MONOSPACE);
        text.setTextSize(12);
        int padding = Math.round(16 * activity.getResources().getDisplayMetrics().density);
        text.setPadding(padding, padding, padding, padding);
        ScrollView scroll = new ScrollView(activity);
        scroll.addView(text);
        AlertDialog dialog = new AlertDialog.Builder(activity)
                .setTitle(R.string.log_share_title)
                .setView(scroll)
                .setPositiveButton(android.R.string.ok, null)
                .setNeutralButton(R.string.refresh, null)
                .setNegativeButton(R.string.clear_log, null)
                .create();
        dialog.setOnShowListener(ignored -> {
            Button refreshButton = dialog.getButton(AlertDialog.BUTTON_NEUTRAL);
            Button clearButton = dialog.getButton(AlertDialog.BUTTON_NEGATIVE);
            Runnable disableActions = () -> {
                refreshButton.setEnabled(false);
                clearButton.setEnabled(false);
            };
            Runnable refresh = () -> {
                text.setText(R.string.log_loading);
                disableActions.run();
                Logger.readCurrentLog(activity, (snapshot, error) -> activity.runOnUiThread(() -> {
                    if (activity.isFinishing() || activity.isDestroyed() || !dialog.isShowing()) {
                        return;
                    }
                    if (error != null) {
                        text.setText(R.string.log_read_failed);
                    } else {
                        text.setText(snapshot.isEmpty() ? activity.getString(R.string.log_empty) : snapshot);
                    }
                    refreshButton.setEnabled(true);
                    clearButton.setEnabled(true);
                }));
            };
            refreshButton.setOnClickListener(view -> refresh.run());
            clearButton.setOnClickListener(view -> {
                disableActions.run();
                Logger.clear(activity, cleared -> activity.runOnUiThread(() -> {
                    if (activity.isFinishing() || activity.isDestroyed() || !dialog.isShowing()) {
                        return;
                    }
                    Toast.makeText(activity, cleared ? R.string.log_cleared : R.string.log_clear_failed,
                            Toast.LENGTH_SHORT).show();
                    refresh.run();
                }));
            });
            refresh.run();
        });
        dialog.show();
    }
}
