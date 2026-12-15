package com.skystream.ssmusic;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PortraitViewportTest {
    @Test
    public void rotationPreservesPortraitViewportAndFitsWholePage() {
        for (int[] size : new int[][]{{1080, 2400}, {720, 1280}, {800, 1280}}) {
            PlaybackWebView.PortraitViewport portrait =
                    new PlaybackWebView.PortraitViewport(size[0], size[1]);
            PlaybackWebView.PortraitViewport landscape =
                    new PlaybackWebView.PortraitViewport(size[1], size[0]);
            assertEquals(portrait.width, landscape.width);
            assertEquals(portrait.height, landscape.height);
            assertTrue(landscape.height > landscape.width);
            assertEquals(1f, portrait.scale, 0f);
            assertEquals(size[0], landscape.height * landscape.scale, 0.001f);
            assertTrue(landscape.width * landscape.scale <= size[1]);
        }
    }

    @Test
    public void scaledTouchCoordinatesKeepPhysicalSwipeThresholdsAndPageFractions() {
        PlaybackWebView.PortraitViewport viewport = new PlaybackWebView.PortraitViewport(2400, 1080);
        MediaSwipeGesture gesture = new MediaSwipeGesture(12, 60);
        long token = gesture.start(100 * viewport.scale, 100 * viewport.scale);
        assertTrue(gesture.resolveEligibility(token, true));
        gesture.move(100 * viewport.scale + 60, 100 * viewport.scale);
        assertEquals("right", gesture.finish());
        float localDelta = 60 / viewport.scale;
        assertEquals(localDelta / viewport.width, 60 / (viewport.width * viewport.scale), 0.0001f);
    }

    @Test
    public void emptyAndSquareWindowsDoNotProduceInvalidScale() {
        PlaybackWebView.PortraitViewport empty = new PlaybackWebView.PortraitViewport(0, 0);
        assertEquals(1f, empty.scale, 0f);
        PlaybackWebView.PortraitViewport square = new PlaybackWebView.PortraitViewport(600, 600);
        assertEquals(1f, square.scale, 0f);
        assertTrue(square.height >= square.width);
    }
}
