import importlib.util,pathlib,unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('scanner',ROOT/'scripts/scan-extract-coordinates.py');scanner=importlib.util.module_from_spec(spec);spec.loader.exec_module(scanner)
class CoordinateTableTests(unittest.TestCase):
 def fixture(self,incoming=False):
  points=[(1200000,600000),(1200010,600000),(1200010,600010),(1200000,600010),(1200000,600000)]
  return '\n'.join(f'{1 if i==4 else i+1} {x:.2f} {y:.2f}'+(' 10.00' if (i>0 if incoming else i<4) else '') for i,(x,y) in enumerate(points))
 def test_closed_square_outgoing_lengths(self):
  r=scanner.table(self.fixture());self.assertEqual(r['status'],'candidate');self.assertEqual(r['area_m2'],100);self.assertEqual(r['side_checks'],4);self.assertEqual(r['side_alignment'],0)
 def test_incoming_edge_layout(self):
  r=scanner.table(self.fixture(True));self.assertEqual(r['status'],'candidate');self.assertEqual(r['side_checks'],4);self.assertEqual(r['side_alignment'],1)
 def test_missing_closing_vertex_not_eligible(self):self.assertEqual(scanner.table('\n'.join(self.fixture().splitlines()[:-1]))['status'],'needs_review')
 def test_transcribed_coordinate_does_not_pass_side_check(self):self.assertEqual(scanner.table(self.fixture().replace('1200010.00 600010.00','1200020.00 600010.00'))['status'],'needs_review')
 def test_mixed_edge_alignment_is_not_guessed(self):self.assertEqual(scanner.table(self.fixture().replace('10.00','90.00',1))['status'],'needs_review')
 def test_empty_source_stays_unlocated(self):self.assertEqual(scanner.table('TRICH LUC BAN DO\nNo coordinates')['status'],'needs_review')
if __name__=='__main__':unittest.main()
