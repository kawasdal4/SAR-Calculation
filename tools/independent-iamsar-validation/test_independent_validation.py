import json, math, pathlib, unittest
from reference import direct,inverse,rectangle,parallel_sweep,plane,area,clip,csc
ROOT=pathlib.Path(__file__).parent

class IndependentValidation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        p=ROOT/'work'/'production-output.json'
        if not p.exists(): raise RuntimeError('Run exporter first: npx --yes bun tools/independent-iamsar-validation/export.ts')
        cls.data=json.loads(p.read_text())
        cls.spec=json.loads((ROOT/'fixtures.json').read_text())
    def test_fixture_a_rotated_rectangles_and_prod_waypoints(self):
        self.assertEqual(len(self.data['fixtures']),4)
        for f in self.data['fixtures']:
            with self.subTest(fixture=f['id']):
                i=f['input']; expected=rectangle((0,0),40,20,i['orientationDeg']); projected=[plane(p,(0,0)) for p in expected]
                self.assertAlmostEqual(area(projected),800,delta=.1)
                self.assertEqual(len(f['output']['segments']),19) # 10 search legs + 9 connectors
                reference_waypoints=parallel_sweep((0,0),40,20,2,i['orientationDeg'])
                self.assertEqual(len(reference_waypoints),len(f['output']['waypoints']))
                waypoint_errors=[inverse(p['lat'],p['lng'],q[0],q[1])[0] for p,q in zip(f['output']['waypoints'],reference_waypoints)]
                self.assertLessEqual(max(waypoint_errors),.12)
                search=f['output']['segments'][::2]
                # First/last search legs sit 2 NM inside rectangle ends and do not lie on perimeter.
                for s in search:
                    d,az,_=inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng'])
                    self.assertAlmostEqual(d,38,delta=.1); self.assertLess(abs((az-i['orientationDeg']+90)%180-90),.25)
                for s in f['output']['segments'][1::2]:
                    self.assertAlmostEqual(inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng'])[0],2,delta=.1)
                self.assertEqual(f['output']['csp'],f['output']['waypoints'][0]);self.assertEqual(f['output']['exitPoint'],f['output']['waypoints'][-1])
                self.assertLessEqual(waypoint_errors[0],.12);self.assertLessEqual(waypoint_errors[-1],.12)
    def test_fixture_b_exact_gap_overlap_areas(self):
        # Independent planar NM reference for 100x40 rectangles; A2 shifts by 0, +0.1 gap, -0.1 overlap.
        cases=[([(0,0),(50,0),(50,40),(0,40)],[(50,0),(100,0),(100,40),(50,40)],0,0),
               ([(0,0),(49.9,0),(49.9,40),(0,40)],[(50,0),(100,0),(100,40),(50,40)],4,0),
               ([(0,0),(50,0),(50,40),(0,40)],[(49.9,0),(100,0),(100,40),(49.9,40)],0,4)]
        overall=[(0,0),(100,0),(100,40),(0,40)]
        for a,b,gap,overlap in cases:
            ov=area(clip(a,b)); union=area(a)+area(b)-ov; unassigned=area(overall)-union
            self.assertAlmostEqual(ov,overlap,places=6);self.assertAlmostEqual(unassigned,gap,places=6)
    def test_fixture_b_production_polygons_against_reference(self):
        for f,gap_expected,overlap_expected in [('B1',0,0),('B2',4,0),('B3',0,4)]:
            with self.subTest(fixture=f):
                item=next(x for x in self.data['areaFixtures'] if x['id']==f)
                pl=lambda polygon:[plane((p['lat'],p['lng']),(0,0)) for p in polygon]
                overall=pl(item['overall']);a=pl(item['a']);b=pl(item['b'])
                a_inside=clip(a,overall);b_inside=clip(b,overall);intersection=area(clip(a_inside,b_inside))
                gap=area(overall)-(area(a_inside)+area(b_inside)-intersection)
                self.assertAlmostEqual(area(overall),4000,delta=.1)
                self.assertAlmostEqual(gap,gap_expected,delta=.15)
                self.assertAlmostEqual(intersection,overlap_expected,delta=.15)
    def test_geodesic_roundtrip_and_rotation_invariants(self):
        for bearing in (0,45,90,135,180,270,315):
            p=direct(12.3,179.7,bearing,20); d,az,_=inverse(12.3,179.7,*p);self.assertAlmostEqual(d,20,places=7);self.assertLess(abs(((az-bearing+180)%360)-180),1e-7)
        self.assertAlmostEqual(inverse(0,0,*direct(0,0,90,1))[0],1,places=8)
    def test_fixture_f_csc_equation_cycle_and_advance(self):
        q=self.spec['csc'];r=csc(q['spacingNm'],q['aircraftTasKts'],q['legLengthNm']);self.assertEqual(r['vessel_speed_kts'],q['expectedVesselSpeedKts']);self.assertEqual(r['cycle_minutes'],q['expectedCycleMinutes']);self.assertAlmostEqual(r['advance_nm'],q['expectedVesselAdvanceNm'])
        for s in (.5,1,2,4,8):
            q=csc(s,120,10);self.assertAlmostEqual(q['advance_nm'],s)
    def test_production_csc_inputs_equal_fixture_values(self):
        self.assertEqual(self.data['csc']['plannedVesselSpeedKts'],20)

if __name__=='__main__':unittest.main()
