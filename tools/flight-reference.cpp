// Optional test adapter. Supply the unmodified, separately obtained SkyDuel
// flight.hpp on the compiler's include path. No dependency in the web game.
#include <iomanip>
#include <iostream>
#include "flight.hpp"

int main() {
  using namespace skyduel;
  std::cout << std::setprecision(17);
  FlightConfig config;
  int frames;
  double height, speed, pitch;
  while (std::cin >> frames >> height >> speed >> pitch) {
    if (frames < 0) {
      Vec3 w, moment;
      if (!(std::cin >> w.x >> w.y >> w.z >> moment.x >> moment.y >> moment.z)) return 2;
      const Vec3 dw = angular_acceleration(w, moment, config.aircraft.inertia);
      std::cout << dw.x << ' ' << dw.y << ' ' << dw.z << '\n';
      continue;
    }
    auto s = create_aircraft({0, 0, -height}, speed, 0, pitch, config);
    for (int i=0; i<frames; ++i) {
      Controls u;
      if (!(std::cin >> u.throttle >> u.roll >> u.pitch >> u.yaw)) return 2;
      step_flight(s, u, config);
      step_flight(s, u, config);
      const auto angles=to_euler(s.attitude);
      // Report right, up, forward. Positive bank means right wing down.
      std::cout << s.position.y << ' ' << -s.position.z << ' ' << s.position.x << ' '
                << s.velocity.y << ' ' << -s.velocity.z << ' ' << s.velocity.x << ' '
                << angles.roll << ' ' << angles.pitch << ' ' << angles.yaw << ' '
                << s.rates.x << ' ' << s.rates.y << ' ' << s.rates.z << '\n';
    }
  }
  return std::cin.eof() ? 0 : 1;
}
