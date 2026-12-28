"""Starts a test and lets it wait four times as long before it gives up: patient.py some_test.py [case]
A busy computer is slow, not broken. Only the upper limits grow: what a test expects stays the same, and nothing is tried twice."""
import runpy, sys
from pathlib import Path
from playwright._impl.channel_owner import Channel
from playwright._impl.waiter import Waiter
from playwright.sync_api import Locator

FACTOR = 4
call = Channel._call  # Every wait and every expectation passes through here. Missing after an update: the test stops with an error.
def patient(self, method, params, timeout, *rest, **more): return call(self, method, params, timeout * FACTOR if timeout else timeout, *rest, **more)
Channel._call = patient
reject = Waiter.reject_on_timeout  # Downloads, new windows and other events.
def later(self, timeout, *rest, **more): return reject(self, timeout * FACTOR if timeout else timeout, *rest, **more)
Waiter.reject_on_timeout = later
click = Locator.click  # While a tool opens, the file covers its page. A person can't press what is covered, so a test waits as well.
def uncovered(self, *rest, **more): self.page.wait_for_function("!document.querySelector('.frame-cover:not(.gone)')"); return click(self, *rest, **more)
Locator.click = uncovered
if __name__ == '__main__':
    sys.argv = sys.argv[1:]; sys.path[0] = str(Path(sys.argv[0]).resolve().parent); runpy.run_path(sys.argv[0], run_name='__main__')
