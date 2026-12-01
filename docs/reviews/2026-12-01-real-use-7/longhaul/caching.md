# Longhaul study note: caching

Prompt caching reuses previously processed input when requests share a matching prefix. It can reduce latency or cost without making the model remember new facts permanently. Put stable instructions before changing request details when the provider supports prefix caching. Measure cache hits and end-to-end time instead of assuming every repeated request benefits.
